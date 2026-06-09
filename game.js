// =============================================================================
// LianLianKan -- Game Logic
// =============================================================================

// ---- Constants ----
const SHAPES = ["circle","square","triangle","diamond","plus","star"];
const COLORS = [
  { name:"red",    css:"#e74c3c" },
  { name:"blue",   css:"#3498db" },
  { name:"green",  css:"#2ecc71" },
  { name:"orange", css:"#f39c12" },
  { name:"purple", css:"#9b59b6" },
  { name:"teal",   css:"#1abc9c" },
  { name:"pink",   css:"#e91e63" },
];

const LEVELS = {
  easy:   { rows:6, cols:8,  types:12, time:90, label:"Easy" },
  medium: { rows:8, cols:10, types:20, time:60, label:"Medium" },
  hard:   { rows:8, cols:12, types:24, time:45, label:"Hard" },
};

// 42 tile-type definitions (6 shapes x 7 colors)
const ALL_TILE_TYPES = [];
for (let s=0; s<SHAPES.length; s++)
  for (let c=0; c<COLORS.length; c++)
    ALL_TILE_TYPES.push({ shape:SHAPES[s], color:COLORS[c] });

// ---- Game State ----
let grid         = [];
let rows         = 0;
let cols         = 0;
let numTypes     = 0;
let totalTime    = 0;
let tileTypes    = [];
let selected     = null;
let score        = 0;
let combo        = 0;
let comboTimer   = null;
let timeLeft     = 0;
let timerInterval= null;
let hintsLeft    = 3;
let state        = "idle";
let currentLevel = "easy";
let lastMatchTime= 0;

// ---- DOM ----
const boardEl     = document.getElementById("board");
const timerEl     = document.getElementById("timer");
const scoreEl     = document.getElementById("score");
const levelNameEl = document.getElementById("levelName");
const hintBtn     = document.getElementById("hintBtn");
const hintCountEl = document.getElementById("hintCount");
const restartBtn  = document.getElementById("restartBtn");
const overlayEl   = document.getElementById("overlay");
const messageEl   = document.getElementById("message");
const levelBtns   = document.querySelectorAll(".level-btn");

// =============================================================================
// UTILITY
// =============================================================================
function shuffleArray(arr) {
  for (let i=arr.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [arr[i],arr[j]] = [arr[j],arr[i]];
  }
}

function formatTime(s) {
  const m = Math.floor(s/60);
  return String(m).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
}

// =============================================================================
// PATH FINDING
// =============================================================================
function isEmpty(r,c) {
  if (r<0 || r>rows+1 || c<0 || c>cols+1) return false;
  if (r===0 || r===rows+1 || c===0 || c===cols+1) return true;
  return grid[r][c]===null;
}

function straightClear(r1,c1,r2,c2) {
  if (r1===r2) {
    for (let c=Math.min(c1,c2)+1; c<Math.max(c1,c2); c++)
      if (!isEmpty(r1,c)) return false;
    return true;
  }
  if (c1===c2) {
    for (let r=Math.min(r1,r2)+1; r<Math.max(r1,r2); r++)
      if (!isEmpty(r,c1)) return false;
    return true;
  }
  return false;
}

function canConnect(r1,c1,r2,c2) {
  if (r1===r2 && c1===c2) return false;
  if (grid[r1][c1]!==grid[r2][c2]) return false;

  // 0 turns
  if ((r1===r2 || c1===c2) && straightClear(r1,c1,r2,c2)) return true;

  // 1 turn  L-shape
  if (isEmpty(r1,c2) && straightClear(r1,c1,r1,c2) && straightClear(r1,c2,r2,c2)) return true;
  if (isEmpty(r2,c1) && straightClear(r1,c1,r2,c1) && straightClear(r2,c1,r2,c2)) return true;

  // 2 turns  Z-shape (rows)
  for (let r=0; r<=rows+1; r++) {
    if (isEmpty(r,c1) && isEmpty(r,c2) &&
        straightClear(r1,c1,r,c1) && straightClear(r,c1,r,c2) && straightClear(r,c2,r2,c2))
      return true;
  }
  // 2 turns  Z-shape (cols)
  for (let c=0; c<=cols+1; c++) {
    if (isEmpty(r1,c) && isEmpty(r2,c) &&
        straightClear(r1,c1,r1,c) && straightClear(r1,c,r2,c) && straightClear(r2,c,r2,c2))
      return true;
  }
  return false;
}

function findHint() {
  const groups={};
  for (let r=1; r<=rows; r++)
    for (let c=1; c<=cols; c++)
      if (grid[r][c]!==null) {
        const t=grid[r][c];
        if (!groups[t]) groups[t]=[];
        groups[t].push({r,c});
      }
  for (const cells of Object.values(groups))
    for (let i=0; i<cells.length; i++)
      for (let j=i+1; j<cells.length; j++)
        if (canConnect(cells[i].r,cells[i].c,cells[j].r,cells[j].c))
          return [cells[i],cells[j]];
  return null;
}

function hasValidMoves() { return findHint()!==null; }

// =============================================================================
// GRID
// =============================================================================
function isBoardEmpty() {
  for (let r=1; r<=rows; r++)
    for (let c=1; c<=cols; c++)
      if (grid[r][c]!==null) return false;
  return true;
}

function initGrid() {
  const cfg=LEVELS[currentLevel];
  rows=cfg.rows; cols=cfg.cols; numTypes=cfg.types; totalTime=cfg.time;
  timeLeft=totalTime; hintsLeft=3; score=0; combo=0;
  if (comboTimer) clearTimeout(comboTimer);
  selected=null; state="idle";

  grid=[];
  for (let r=0; r<=rows+1; r++) grid[r]=new Array(cols+2).fill(null);

  tileTypes=ALL_TILE_TYPES.slice(0,numTypes);
  const totalCells=rows*cols;
  const perType=totalCells/numTypes;
  const tiles=[];
  for (let i=0; i<numTypes; i++)
    for (let j=0; j<perType; j++) tiles.push(i);
  shuffleArray(tiles);

  let idx=0;
  for (let r=1; r<=rows; r++)
    for (let c=1; c<=cols; c++) grid[r][c]=tiles[idx++];

  if (!hasValidMoves()) reshuffleTiles();
}

function reshuffleTiles() {
  const pos=[], types=[];
  for (let r=1; r<=rows; r++)
    for (let c=1; c<=cols; c++)
      if (grid[r][c]!==null) { pos.push({r,c}); types.push(grid[r][c]); }
  shuffleArray(types);
  for (let i=0; i<pos.length; i++) grid[pos[i].r][pos[i].c]=types[i];
  if (!hasValidMoves()) reshuffleTiles();
}

// =============================================================================
// SCORING & TIMER
// =============================================================================
function updateScore(match) {
  if (match) {
    const now=Date.now();
    combo = (now-lastMatchTime<3000) ? combo+1 : 1;
    lastMatchTime=now;
    const pts=10*combo;
    score+=pts;
    if (comboTimer) clearTimeout(comboTimer);
    comboTimer=setTimeout(()=>{combo=0;},3000);
    showFloat(pts,combo);
  } else {
    combo=0;
    if (comboTimer) clearTimeout(comboTimer);
  }
  updateUI();
}

function showFloat(pts,mult) {
  const el=document.createElement("div");
  el.className="float-score";
  el.textContent=mult>1?"+"+pts+" x"+mult:"+"+pts;
  const rect=boardEl.getBoundingClientRect();
  el.style.left=(rect.left+rect.width/2-30)+"px";
  el.style.top=(rect.top+rect.height/2-15)+"px";
  boardEl.parentElement.appendChild(el);
  setTimeout(()=>el.remove(),1000);
}

function startTimer() {
  stopTimer();
  timerInterval=setInterval(()=>{
    timeLeft--;
    timerEl.textContent=formatTime(timeLeft);
    if (timeLeft<=10) timerEl.classList.add("timer-warn");
    if (timeLeft<=0) gameOver();
  },1000);
}

function stopTimer() { if (timerInterval) { clearInterval(timerInterval); timerInterval=null; } }

function updateUI() {
  scoreEl.textContent=score;
  timerEl.textContent=formatTime(timeLeft);
  hintCountEl.textContent=hintsLeft;
  levelNameEl.textContent=LEVELS[currentLevel].label;
}

// =============================================================================
// GAME FLOW
// =============================================================================
function startLevel(lvl) {
  currentLevel=lvl;
  initGrid();
  renderBoard();
  updateUI();
  timerEl.classList.remove("timer-warn");
  overlayEl.classList.remove("show");
  startTimer();
  levelBtns.forEach(b=>b.classList.toggle("active",b.dataset.level===lvl));
}

function restartLevel() { stopTimer(); startLevel(currentLevel); }

function gameOver() {
  stopTimer(); state="gameover";
  messageEl.textContent="TIME UP!\nScore: "+score;
  overlayEl.classList.add("show");
}

function winGame() {
  stopTimer(); state="win";
  const bonus=timeLeft*5; score+=bonus; updateUI();
  messageEl.textContent="CLEARED!\nScore: "+score+" (+"+bonus+" time bonus)";
  overlayEl.classList.add("show");
}

function useHint() {
  if (state!=="idle"&&state!=="oneSelected") return;
  if (hintsLeft<=0) return;
  const pair=findHint();
  if (!pair) return;
  hintsLeft--; updateUI();
  if (selected) { highlightTile(selected.r,selected.c,false); selected=null; }
  state="checking";
  highlightTile(pair[0].r,pair[0].c,true,"hint");
  highlightTile(pair[1].r,pair[1].c,true,"hint");
  setTimeout(()=>{
    highlightTile(pair[0].r,pair[0].c,false,"hint");
    highlightTile(pair[1].r,pair[1].c,false,"hint");
    state="idle";
  },1500);
}

// =============================================================================
// TILE INTERACTION
// =============================================================================
function onTileClick(r,c) {
  if (state==="checking"||state==="gameover"||state==="win") return;
  if (grid[r][c]===null) return;

  if (state==="idle") {
    selected={r,c}; state="oneSelected"; highlightTile(r,c,true);
  } else if (state==="oneSelected") {
    if (selected.r===r&&selected.c===c) {
      highlightTile(r,c,false); selected=null; state="idle"; return;
    }
    state="checking"; highlightTile(r,c,true);
    if (canConnect(selected.r,selected.c,r,c)) {
      const sr=selected.r, sc=selected.c;
      setTimeout(()=>{
        removeTiles(sr,sc,r,c); updateScore(true); selected=null;
        if (isBoardEmpty()) winGame();
        else if (!hasValidMoves()) { showMsg("No moves left. Shuffling..."); reshuffleTiles(); renderBoard(); }
        state="idle";
      },200);
    } else {
      const sr=selected.r, sc=selected.c;
      setTimeout(()=>{
        highlightTile(sr,sc,false); highlightTile(r,c,false);
        selected=null; updateScore(false); state="idle";
      },300);
    }
  }
}

function removeTiles(r1,c1,r2,c2) {
  grid[r1][c1]=null; grid[r2][c2]=null;
  const a=getCell(r1,c1), b=getCell(r2,c2);
  if (a) a.classList.add("removing");
  if (b) b.classList.add("removing");
  setTimeout(()=>{
    [a,b].forEach(cell=>{
      if (!cell) return;
      cell.classList.remove("tile","removing","selected","hint");
      cell.innerHTML="";
      cell.className="cell";
    });
  },350);
}

function highlightTile(r,c,on,cls) {
  const cell=getCell(r,c);
  if (!cell) return;
  cell.classList[on?"add":"remove"](cls||"selected");
}

function getCell(r,c) { return document.querySelector('.cell[data-row="'+r+'"][data-col="'+c+'"]'); }

// =============================================================================
// RENDERING
// =============================================================================
function renderBoard() {
  boardEl.innerHTML="";
  boardEl.style.aspectRatio=cols+"/"+rows; boardEl.style.gridTemplateColumns="repeat("+cols+", 1fr)";
  boardEl.style.gridTemplateRows="repeat("+rows+", 1fr)";

  for (let r=1; r<=rows; r++) {
    for (let c=1; c<=cols; c++) {
      const cell=document.createElement("div");
      cell.className="cell";
      cell.dataset.row=r; cell.dataset.col=c;

      if (grid[r][c]!==null) {
        const t=tileTypes[grid[r][c]];
        cell.classList.add("tile","shape-"+t.shape);
        cell.style.setProperty("--tile-color",t.color.css);
        const inner=document.createElement("div");
        inner.className="tile-inner";
        cell.appendChild(inner);
        cell.addEventListener("click",(function(rr,cc){
          return function(){ onTileClick(rr,cc); };
        })(r,c));
      }
      boardEl.appendChild(cell);
    }
  }
}

function showMsg(m) {
  messageEl.textContent=m; overlayEl.classList.add("show");
  setTimeout(()=>{ if (state!=="gameover"&&state!=="win") overlayEl.classList.remove("show"); },1200);
}

// =============================================================================
// EVENTS
// =============================================================================
hintBtn.addEventListener("click",useHint);
restartBtn.addEventListener("click",restartLevel);
levelBtns.forEach(b=>b.addEventListener("click",()=>{
  const lvl=b.dataset.level;
  if (lvl!==currentLevel) { stopTimer(); startLevel(lvl); }
}));
overlayEl.addEventListener("click",()=>{ if (state==="gameover"||state==="win") restartLevel(); });

// =============================================================================
// START
// =============================================================================
startLevel("easy");


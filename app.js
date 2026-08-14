const $ = selector => document.querySelector(selector);
const timerLabel = $('#timerLabel'), progressLine = $('#progressLine'), toggleTimer = $('#toggleTimer');
const durationInput = $('#durationInput'), decreaseDuration = $('#decreaseDuration'), increaseDuration = $('#increaseDuration');
const durationControl = $('.duration-control'), taskInput = $('#taskInput'), treeCanvas = $('#treeCanvas');
const plantCeremony = $('#plantCeremony'), plantTree = $('#plantTree');
const ritualTitle = $('#ritualTitle'), ritualCopy = $('#ritualCopy'), ritualTag = $('#ritualTag'), ritualMessage = $('#ritualMessage');
const sessionNumber = $('#sessionNumber'), fruitCount = $('#fruitCount'), recordList = $('#recordList'), recordTotal = $('#recordTotal');
const completionToast = $('#completionToast'), completionTitle = $('#completionTitle'), completionCopy = $('#completionCopy');
const focusMusic = $('#focusMusic'), musicToggle = $('#musicToggle');
const statsToggle = $('#statsToggle'), statsDialog = $('#statsDialog'), statsClose = $('#statsClose');
const developerToggle = $('#developerToggle'), developerDialog = $('#developerDialog'), developerClose = $('#developerClose');
const statsGarden = $('#statsGarden'), statsPeriod = $('#statsPeriod'), statsPrev = $('#statsPrev'), statsNext = $('#statsNext'), statsToday = $('#statsToday');
const statsTomatoes = $('#statsTomatoes'), statsSessions = $('#statsSessions'), statsMinutes = $('#statsMinutes'), statsDays = $('#statsDays');
const statsTabs = [...document.querySelectorAll('.stats-tabs [data-range]')];
const ritualSteps = [...document.querySelectorAll('.ritual-track [data-step]')];
const gardenCard = $('.garden-card');
const stageImages = [
  'assets/series-00-seedling.jpg',
  'assets/series-01-watering.jpg',
  'assets/series-02-fertilizing.jpg',
  'assets/series-03-pest-clearing.jpg',
  'assets/series-04-green-fruit-base.jpg'
];

let planted = false, completed = 0, total = 25 * 60, seconds = total, endAt = 0, interval = null, running = false, records = [];
let duration = 25;
let displayedStage = -1, activeStageLayer = 0;
let audioContext = null, toastTimer = null;
let musicEnabled = true;
const HISTORY_KEY = 'one-tree-tomato-history-v1';
let history = {}, activeDayKey = '', statsRange = 'week', statsCursor = new Date();

focusMusic.volume = .42;

stageImages.forEach(source => { const image = new Image(); image.src = source; });

function escapeHtml(value = '') { return String(value).replace(/[&<>'"]/g, item => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' })[item]); }
function padNumber(value) { return String(value).padStart(2, '0'); }
function dayKey(date = new Date()) { return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`; }
function addDays(date, amount) { const next = new Date(date); next.setDate(next.getDate() + amount); return next; }
function startOfWeek(date) { const start = new Date(date.getFullYear(), date.getMonth(), date.getDate()); start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); return start; }
function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
function writeHistory() {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch {}
}
function ripeCount(sessionCount = completed) { return Math.min(8, Math.max(0, Number(sessionCount) - 3)); }
function persistToday() {
  if (!activeDayKey) activeDayKey = dayKey();
  history[activeDayKey] = {
    planted,
    completed,
    tomatoes: ripeCount(),
    records: records.map(item => ({ ritual:item.ritual, minutes:Number(item.minutes) || 0, task:item.task, time:item.time }))
  };
  writeHistory();
}
function restoreToday() {
  activeDayKey = dayKey();
  const saved = history[activeDayKey];
  planted = Boolean(saved?.planted || saved?.completed);
  completed = Math.max(0, Number(saved?.completed) || 0);
  records = Array.isArray(saved?.records) ? saved.records.map(item => ({
    ritual:String(item.ritual || '专注'),
    minutes:Number(item.minutes) || 0,
    task:String(item.task || ''),
    time:String(item.time || '')
  })) : [];
  plantCeremony.classList.toggle('hidden', planted);
}
function syncMusicToggle() {
  musicToggle.setAttribute('aria-pressed', String(musicEnabled));
  musicToggle.setAttribute('aria-label', musicEnabled ? '关闭专注音乐' : '开启专注音乐');
}
function playFocusMusic(restart = false) {
  if (!musicEnabled) return;
  if (restart) focusMusic.currentTime = 0;
  const play = focusMusic.play();
  if (play?.catch) play.catch(() => {});
}
function pauseFocusMusic(reset = false) {
  focusMusic.pause();
  if (reset) focusMusic.currentTime = 0;
}
function prepareReminder() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  try {
    if (AudioContext && !audioContext) audioContext = new AudioContext();
    if (audioContext?.state === 'suspended') audioContext.resume().catch(() => {});
  } catch {}
  const extensionNotifications = typeof chrome !== 'undefined' && Boolean(chrome.notifications);
  if (!extensionNotifications && 'Notification' in window && Notification.permission === 'default') {
    try {
      const request = Notification.requestPermission();
      if (request?.catch) request.catch(() => {});
    } catch {}
  }
}
function playCompletionChime() {
  if (!audioContext) return;
  const play = () => {
    const now = audioContext.currentTime;
    [[523.25,0],[659.25,.18],[783.99,.36]].forEach(([frequency,offset]) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const start = now + offset, end = start + .42;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(.11, start + .035);
      gain.gain.exponentialRampToValueAtTime(.0001, end);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(end + .02);
    });
  };
  audioContext.state === 'suspended' ? audioContext.resume().then(play).catch(() => {}) : play();
}
function completionEncouragement(count) {
  if (count === 1) return { title:'浇水完成', body:'番茄树喝饱水了。你为今天开了一个好头。' };
  if (count === 2) return { title:'施肥完成', body:'耐心正在积蓄养分。继续保持这份稳定。' };
  if (count === 3) return { title:'打虫完成', body:'杂念被清理了，八颗青番茄已经长上枝头。' };
  if (count <= 11) return { title:`第 ${count - 3} 颗番茄成熟`, body:'你又守住了一段完整的专注，做得很好。' };
  return { title:'本轮专注完成', body:'今天的番茄已经挂满枝头，你的投入仍被认真记录。' };
}
function showCompletionReminder(reminder) {
  completionTitle.textContent = reminder.title;
  completionCopy.textContent = reminder.body;
  completionToast.classList.remove('show');
  void completionToast.offsetWidth;
  completionToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => completionToast.classList.remove('show'), 6500);
  playCompletionChime();
  if (document.hidden && typeof chrome !== 'undefined' && chrome.notifications) {
    try {
      const notice = chrome.notifications.create({
        type:'basic',
        iconUrl:chrome.runtime.getURL('assets/icons/icon-128.png'),
        title:`一树番茄 · ${reminder.title}`,
        message:reminder.body
      });
      if (notice?.catch) notice.catch(() => {});
    } catch {}
  } else if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { new Notification(`一树番茄 · ${reminder.title}`, { body:reminder.body, icon:'assets/tomato-linocut-fruit-v1.png' }); } catch {}
  }
}
function currentRitual() {
  if (completed === 0) return { name:'浇水', tag:'第一次 · 浇水', title:'先浇水，让注意力落地。', copy:'写下一件事，把这段时间完整地交给它。', note:'第一轮专注，为番茄树浇水。' };
  if (completed === 1) return { name:'施肥', tag:'第二次 · 施肥', title:'再施肥，让耐心继续生长。', copy:'重复投入不是枯燥，而是在为结果积蓄养分。', note:'第二轮专注，为番茄树施肥。' };
  if (completed === 2) return { name:'打虫', tag:'第三次 · 打虫', title:'清理杂念，只留下这一件事。', copy:'挡住打扰，守住这段不被切碎的时间。', note:'第三轮专注，为番茄树打虫。' };
  if (completed >= 11) return { name:'继续照料', tag:'今日 · 八颗成熟', title:'八颗番茄，已经全部成熟。', copy:'今天的收获已经挂满枝头，继续专注也会被认真记录。', note:'八颗番茄已经全部成熟。' };
  const fruit = completed - 2;
  return { name:`催熟第 ${fruit} 颗番茄`, tag:`第 ${completed + 1} 次 · 成熟`, title:`让第 ${fruit} 颗番茄，慢慢变红。`, copy:'完成这段专注，八颗青果中的一颗会成熟。', note:`完成这一轮，第 ${fruit} 颗番茄会变红。` };
}
function fruitMarkup() {
  const positions = [
    [32.5,19.5,29,15,-20,-5],
    [40.5,24.5,32,17,24,4],
    [26.5,36.5,31,16,-28,-7],
    [39.5,37.5,28,14,18,6],
    [46.5,47.5,33,18,-18,-4],
    [52.5,50.5,29,15,25,7],
    [29.5,56.5,31,18,-24,-6],
    [41.5,64.5,33,20,20,5]
  ];
  return positions.map(([left,top,size,stem,stemAngle,fruitAngle]) => `<i class="fruit" style="left:${left}%;top:${top}%;--fruit-size:${size}px;--stem-height:${stem}px;--stem-angle:${stemAngle}deg;--fruit-angle:${fruitAngle}deg"><span aria-hidden="true"></span></i>`).join('');
}
function ensureTreeLayers() {
  let layers = [...treeCanvas.querySelectorAll('.stage-image')];
  if (layers.length) return layers;
  treeCanvas.innerHTML = '<img class="stage-image" alt="" /><img class="stage-image" alt="" /><div class="fruit-layer"></div>';
  return [...treeCanvas.querySelectorAll('.stage-image')];
}
function showStage(stage) {
  const layers = ensureTreeLayers();
  if (displayedStage === stage) return;
  const nextLayerIndex = displayedStage < 0 ? 0 : 1 - activeStageLayer;
  const previousLayer = layers[activeStageLayer];
  const nextLayer = layers[nextLayerIndex];
  const reveal = () => requestAnimationFrame(() => {
    nextLayer.classList.add('is-visible');
    if (previousLayer !== nextLayer) previousLayer.classList.remove('is-visible');
  });
  nextLayer.src = stageImages[stage];
  nextLayer.complete ? reveal() : nextLayer.addEventListener('load', reveal, { once:true });
  displayedStage = stage;
  activeStageLayer = nextLayerIndex;
}
function renderTree() {
  const ripeFruits = Math.min(8, Math.max(0, completed - 3));
  const visualStage = completed >= 3 ? 4 : Math.min((running || seconds < total) ? completed + 1 : completed, 3);
  fruitCount.textContent = ripeFruits;
  treeCanvas.className = `tree-canvas ${planted ? 'planted' : 'empty'} stage-${visualStage}${running ? ' growing' : ''}`;
  showStage(visualStage);
  const fruitLayer = treeCanvas.querySelector('.fruit-layer');
  if (!planted || completed < 3) fruitLayer.innerHTML = '';
  else {
    if (fruitLayer.children.length !== 8) fruitLayer.innerHTML = fruitMarkup();
    [...fruitLayer.children].forEach((fruit,index) => fruit.classList.toggle('ripe', index < ripeFruits));
  }
}
function renderRitual() {
  const ritual = currentRitual();
  sessionNumber.textContent = completed + 1;
  ritualTag.textContent = planted ? ritual.tag : '等待栽种';
  ritualTitle.innerHTML = planted ? ritual.title.replace('，','，<br>') : '种一树番茄，<br>是今天的开始。';
  ritualCopy.textContent = planted ? ritual.copy : '从一件值得专注的事开始，照料它，也照料今天的注意力。';
  toggleTimer.textContent = running ? '暂停' : planted ? `开始${ritual.name}` : '先种一树番茄';
  toggleTimer.disabled = !planted;
  gardenCard.classList.toggle('is-planted', planted);
  ritualSteps.forEach((step, index) => {
    const activeStep = Math.min(completed, 3);
    step.classList.toggle('active', planted && index === activeStep);
    step.classList.toggle('done', planted && index < activeStep);
  });
}
function renderClock() { const m = Math.floor(seconds / 60).toString().padStart(2,'0'), s = (seconds % 60).toString().padStart(2,'0'); timerLabel.textContent = `${m}:${s}`; progressLine.style.width = `${((total-seconds)/total)*100}%`; }
function renderRecords() { recordTotal.textContent = `${records.length} 次`; recordList.innerHTML = records.length ? records.map(item => `<div class="record"><div class="record-info"><span class="record-ritual">${item.ritual}</span><span class="record-duration">${item.minutes} 分钟</span><span class="record-name">${escapeHtml(item.task)}</span></div><span class="record-time">${item.time}</span></div>`).join('') : '<p class="empty-records">第一轮专注，会从浇水开始。</p>'; }
function daySnapshot(date) {
  const key = dayKey(date);
  const saved = key === activeDayKey ? { planted, completed, records } : history[key];
  const sessions = Math.max(0, Number(saved?.completed) || 0);
  const savedRecords = Array.isArray(saved?.records) ? saved.records : [];
  const minutes = savedRecords.reduce((sum, item) => sum + (Number(item.minutes) || 0), 0);
  return {
    key,
    date,
    sessions,
    minutes,
    tomatoes: Math.min(8, Math.max(0, Number(saved?.tomatoes ?? ripeCount(sessions)) || 0)),
    active: Boolean(saved?.planted || sessions),
    future: key > dayKey()
  };
}
function datesForRange(range, cursor) {
  if (range === 'week') {
    const start = startOfWeek(cursor);
    return Array.from({ length:7 }, (_, index) => addDays(start, index));
  }
  if (range === 'month') {
    const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    return Array.from({ length:count }, (_, index) => new Date(cursor.getFullYear(), cursor.getMonth(), index + 1));
  }
  const start = new Date(cursor.getFullYear(), 0, 1);
  const count = Math.round((new Date(cursor.getFullYear() + 1, 0, 1) - start) / 86400000);
  return Array.from({ length:count }, (_, index) => addDays(start, index));
}
function miniTreeMarkup(snapshot, compact = false) {
  const fruits = Array.from({ length:snapshot.tomatoes }, () => '<i></i>').join('');
  return `<span class="mini-garden${compact ? ' compact' : ''}${snapshot.active ? ' cultivated' : ''}"><span class="mini-tree">${fruits}</span><span class="mini-soil"></span></span>`;
}
function fullDayMarkup(snapshot) {
  const weekdays = ['日','一','二','三','四','五','六'];
  const status = snapshot.future ? '尚未到来' : snapshot.tomatoes ? `${snapshot.tomatoes} 颗成熟` : snapshot.sessions ? '正在生长' : '未栽培';
  return `<article class="day-plot${snapshot.key === dayKey() ? ' today' : ''}${snapshot.future ? ' future' : ''}" title="${snapshot.key} · ${status}">
    <header><small>周${weekdays[snapshot.date.getDay()]}</small><strong>${snapshot.date.getMonth() + 1}/${snapshot.date.getDate()}</strong></header>
    ${miniTreeMarkup(snapshot)}
    <footer><span>${status}</span><em>${snapshot.sessions ? `${snapshot.sessions} 次专注` : ''}</em></footer>
  </article>`;
}
function monthGardenMarkup(dates) {
  const firstOffset = (dates[0].getDay() + 6) % 7;
  const weekdayHead = ['一','二','三','四','五','六','日'].map(day => `<small class="calendar-weekday">${day}</small>`).join('');
  const blanks = Array.from({ length:firstOffset }, () => '<span class="calendar-blank"></span>').join('');
  return `<div class="calendar-grid">${weekdayHead}${blanks}${dates.map(date => fullDayMarkup(daySnapshot(date))).join('')}</div>`;
}
function yearGardenMarkup(year) {
  return Array.from({ length:12 }, (_, month) => {
    const count = new Date(year, month + 1, 0).getDate();
    const dates = Array.from({ length:count }, (_, index) => new Date(year, month, index + 1));
    const offset = (dates[0].getDay() + 6) % 7;
    const snapshots = dates.map(daySnapshot);
    const tomatoes = snapshots.reduce((sum, item) => sum + item.tomatoes, 0);
    const blanks = Array.from({ length:offset }, () => '<span class="year-blank"></span>').join('');
    const trees = snapshots.map(snapshot => `<span class="year-day${snapshot.key === dayKey() ? ' today' : ''}${snapshot.future ? ' future' : ''}" title="${snapshot.key} · ${snapshot.tomatoes} 颗成熟">${miniTreeMarkup(snapshot, true)}</span>`).join('');
    return `<section class="month-grove"><header><strong>${month + 1} 月</strong><span>${tomatoes} 颗</span></header><div class="year-day-grid">${blanks}${trees}</div></section>`;
  }).join('');
}
function periodStart(range, cursor) {
  if (range === 'week') return startOfWeek(cursor);
  if (range === 'month') return new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  return new Date(cursor.getFullYear(), 0, 1);
}
function periodLabel(range, dates) {
  if (range === 'year') return `${dates[0].getFullYear()} 年`;
  if (range === 'month') return `${dates[0].getFullYear()} 年 ${dates[0].getMonth() + 1} 月`;
  const first = dates[0], last = dates[dates.length - 1];
  return first.getFullYear() === last.getFullYear()
    ? `${first.getFullYear()} 年 ${first.getMonth() + 1}/${first.getDate()}—${last.getMonth() + 1}/${last.getDate()}`
    : `${first.getFullYear()} 年 ${first.getMonth() + 1}/${first.getDate()}—${last.getFullYear()} 年 ${last.getMonth() + 1}/${last.getDate()}`;
}
function renderStats() {
  persistToday();
  const dates = datesForRange(statsRange, statsCursor);
  const snapshots = dates.map(daySnapshot);
  statsPeriod.textContent = periodLabel(statsRange, dates);
  statsTomatoes.textContent = snapshots.reduce((sum, item) => sum + item.tomatoes, 0);
  statsSessions.textContent = snapshots.reduce((sum, item) => sum + item.sessions, 0);
  statsMinutes.textContent = snapshots.reduce((sum, item) => sum + item.minutes, 0);
  statsDays.textContent = snapshots.filter(item => item.active).length;
  statsGarden.className = `stats-garden ${statsRange}-view`;
  if (statsRange === 'week') statsGarden.innerHTML = `<div class="week-garden">${snapshots.map(fullDayMarkup).join('')}</div>`;
  else if (statsRange === 'month') statsGarden.innerHTML = monthGardenMarkup(dates);
  else statsGarden.innerHTML = `<div class="year-garden">${yearGardenMarkup(statsCursor.getFullYear())}</div>`;
  statsTabs.forEach(tab => {
    const active = tab.dataset.range === statsRange;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  statsNext.disabled = dayKey(periodStart(statsRange, statsCursor)) >= dayKey(periodStart(statsRange, new Date()));
}
function moveStatsPeriod(direction) {
  if (statsRange === 'week') statsCursor = addDays(statsCursor, direction * 7);
  else if (statsRange === 'month') statsCursor = new Date(statsCursor.getFullYear(), statsCursor.getMonth() + direction, 1);
  else statsCursor = new Date(statsCursor.getFullYear() + direction, 0, 1);
  renderStats();
}
function ensureCurrentDay() {
  const currentKey = dayKey();
  if (!activeDayKey || currentKey === activeDayKey) return;
  persistToday();
  stopTimer();
  pauseFocusMusic(true);
  history = readHistory();
  restoreToday();
  seconds = total;
  taskInput.value = '';
  ritualMessage.textContent = planted ? '新的一天，从上次保存的栽培进度继续。' : '种下一树番茄后，第一轮专注会为它浇水。';
  renderTree(); renderRitual(); renderClock(); renderRecords();
}
function syncDuration() { durationInput.value = duration; [durationInput,decreaseDuration,increaseDuration].forEach(element => element.disabled = running); durationControl.classList.toggle('locked',running); }
function setDuration(value) { if(running) return; duration = Math.min(180,Math.max(1,Number.parseInt(value,10)||25)); total = duration*60; seconds=total; durationInput.value=duration; ritualMessage.textContent = `本次专注设置为 ${duration} 分钟。`; renderClock(); renderTree(); }
function stopTimer() { clearInterval(interval); interval=null; running=false; endAt=0; pauseFocusMusic(); syncDuration(); renderRitual(); renderTree(); }
function finishTimer() { const ritual=currentRitual(); stopTimer(); pauseFocusMusic(true); records.unshift({ ritual:ritual.name, minutes:total/60, task:taskInput.value.trim(), time:new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}) }); completed+=1; seconds=total; taskInput.value=''; persistToday(); const reminder=completionEncouragement(completed); ritualMessage.textContent=reminder.body; showCompletionReminder(reminder); renderTree(); treeCanvas.classList.add('stage-arrival'); setTimeout(()=>treeCanvas.classList.remove('stage-arrival'),1500); renderRitual(); renderClock(); renderRecords(); if(statsDialog.open) renderStats(); }
function tick() { seconds=Math.max(0,Math.ceil((endAt-Date.now())/1000)); renderClock(); if(seconds===0) finishTimer(); }
plantTree.addEventListener('click',()=>{ prepareReminder(); planted=true; plantCeremony.classList.add('hidden'); ritualMessage.textContent='一树番茄已经种下。写下第一轮要做的事，准备为它浇水。'; persistToday(); renderTree(); renderRitual(); });
toggleTimer.addEventListener('click',()=>{ if(!planted) return; if(running){ seconds=Math.max(0,Math.ceil((endAt-Date.now())/1000)); stopTimer(); ritualMessage.textContent='已暂停，树会在这里等你回来。'; renderClock(); return; } const task=taskInput.value.trim(); if(!task){ taskInput.focus(); ritualMessage.textContent='开始前，请写下这 25 分钟只做的一件事。'; return; } const freshStart=seconds===total; prepareReminder(); running=true; endAt=Date.now()+seconds*1000; playFocusMusic(freshStart); ritualMessage.textContent=`正在${currentRitual().name}：“${task}”。`; syncDuration(); renderRitual(); renderTree(); tick(); interval=setInterval(tick,250); });
musicToggle.addEventListener('click',()=>{ musicEnabled=!musicEnabled; syncMusicToggle(); if(musicEnabled&&running) playFocusMusic(); else pauseFocusMusic(); });
statsToggle.addEventListener('click',()=>{ ensureCurrentDay(); statsCursor=new Date(); renderStats(); statsDialog.showModal(); });
statsClose.addEventListener('click',()=>statsDialog.close());
statsDialog.addEventListener('click',event=>{ if(event.target===statsDialog) statsDialog.close(); });
developerToggle.addEventListener('click',()=>developerDialog.showModal());
developerClose.addEventListener('click',()=>developerDialog.close());
developerDialog.addEventListener('click',event=>{ if(event.target===developerDialog) developerDialog.close(); });
statsPrev.addEventListener('click',()=>moveStatsPeriod(-1));
statsNext.addEventListener('click',()=>moveStatsPeriod(1));
statsToday.addEventListener('click',()=>{ statsCursor=new Date(); renderStats(); });
statsTabs.forEach(tab=>tab.addEventListener('click',()=>{ statsRange=tab.dataset.range; statsCursor=new Date(); renderStats(); }));
$('#resetTimer').addEventListener('click',()=>{stopTimer();pauseFocusMusic(true);seconds=total;renderClock();renderTree();ritualMessage.textContent='本次专注已重置，番茄树的成长保持不变。'});decreaseDuration.addEventListener('click',()=>setDuration(duration-1));increaseDuration.addEventListener('click',()=>setDuration(duration+1));durationInput.addEventListener('change',()=>setDuration(durationInput.value));durationInput.addEventListener('keydown',event=>{if(event.key==='Enter')durationInput.blur()});$('#resetToday').addEventListener('click',()=>{stopTimer();pauseFocusMusic(true);planted=false;completed=0;records=[];seconds=total;taskInput.value='';plantCeremony.classList.remove('hidden');delete history[activeDayKey];writeHistory();ritualMessage.textContent='种下一树番茄后，第一轮专注会为它浇水。';renderTree();renderRitual();renderClock();renderRecords();if(statsDialog.open)renderStats()});
window.addEventListener('beforeunload',()=>{ if(planted||completed||records.length) persistToday(); });
setInterval(ensureCurrentDay, 60000);
history=readHistory();restoreToday();
renderTree();renderRitual();renderClock();renderRecords();syncDuration();syncMusicToggle();

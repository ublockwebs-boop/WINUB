const desktopIcons = document.getElementById('desktop-icons');
const windowLayer = document.getElementById('window-layer');
const taskbarWindows = document.getElementById('taskbar-windows');
const contextMenu = document.getElementById('context-menu');
const clockEl = document.getElementById('taskbar-clock');

let games = [];
let zIndex = 10;
const windows = new Map();

const folderSvg = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#f6d365" d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v2H2z"/><path fill="#f7bf34" d="M2 8h20v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/></svg>`)}`;

init();

async function init() {
  const response = await fetch('./data/games.json');
  games = await response.json();
  renderDesktop();
  startClock();
  window.addEventListener('click', () => hideContextMenu());
  document.getElementById('desktop').addEventListener('contextmenu', (e) => {
    if (e.target.closest('.window')) return;
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      { label: 'Refresh Desktop', onClick: () => renderDesktop() },
      { label: 'Open All Games Folder', onClick: () => openFolder('All Games', games) },
      { label: 'Close All Windows', onClick: closeAllWindows }
    ]);
  });
}

function renderDesktop() {
  desktopIcons.innerHTML = '';
  const folders = new Map();
  games.forEach((game) => {
    const key = game.Categories?.[0] || 'Other';
    if (!folders.has(key)) folders.set(key, []);
    folders.get(key).push(game);
  });

  createDesktopFolder('All Games', games);
  [...folders.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 15)
    .forEach(([name, entries]) => createDesktopFolder(`${name} (${entries.length})`, entries));
}

function createDesktopFolder(label, entries) {
  const icon = document.createElement('div');
  icon.className = 'desktop-icon folder';
  icon.innerHTML = `<img src="${folderSvg}" alt="Folder" /><div>${label}</div>`;
  icon.ondblclick = () => openFolder(label, entries);
  desktopIcons.appendChild(icon);
}

function openFolder(name, entries) {
  const win = createWindow(name);
  const content = win.querySelector('.window-content');
  const grid = document.createElement('div');
  grid.className = 'folder-grid';
  entries.forEach((game) => {
    const item = document.createElement('button');
    item.className = 'folder-item';
    item.innerHTML = `<img src="${game.Icon}" alt="${game.Title}"/><div>${game.Title}</div><span class="badge">${game.badge}</span>`;
    item.oncontextmenu = (e) => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, [
        { label: `Open ${game.Title}`, onClick: () => openGame(game) },
        { label: 'Open in Fullscreen Window', onClick: () => openGame(game, true) }
      ]);
    };
    item.onclick = () => openGame(game);
    grid.appendChild(item);
  });
  content.appendChild(grid);
}

function openGame(game, maximize = false) {
  const win = createWindow(game.Title);
  const content = win.querySelector('.window-content');
  content.innerHTML = `<iframe src="${game.IFrame}" allowfullscreen loading="lazy"></iframe>`;
  if (maximize) toggleMaximize(win, true);
}

function createWindow(title) {
  const template = document.getElementById('window-template');
  const win = template.content.firstElementChild.cloneNode(true);
  win.style.left = `${60 + windows.size * 24}px`;
  win.style.top = `${40 + windows.size * 20}px`;
  win.style.zIndex = ++zIndex;
  win.querySelector('.window-title').textContent = title;
  windowLayer.appendChild(win);

  setupWindowInteractions(win);
  setupTaskbarEntry(win, title);
  activateWindow(win);
  return win;
}

function setupWindowInteractions(win) {
  const header = win.querySelector('.window-header');
  const resizeHandle = win.querySelector('.resize-handle');

  header.addEventListener('mousedown', (event) => {
    if (win.classList.contains('maximized')) return;
    if (event.target.closest('.window-controls')) return;
    activateWindow(win);
    const rect = win.getBoundingClientRect();
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;

    const move = (e) => {
      win.style.left = `${Math.max(0, e.clientX - offsetX)}px`;
      win.style.top = `${Math.max(0, e.clientY - offsetY)}px`;
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', () => document.removeEventListener('mousemove', move), { once: true });
  });

  resizeHandle.addEventListener('mousedown', (event) => {
    event.preventDefault();
    activateWindow(win);
    const rect = win.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startW = rect.width;
    const startH = rect.height;

    const resize = (e) => {
      win.style.width = `${Math.max(320, startW + (e.clientX - startX))}px`;
      win.style.height = `${Math.max(200, startH + (e.clientY - startY))}px`;
    };
    document.addEventListener('mousemove', resize);
    document.addEventListener('mouseup', () => document.removeEventListener('mousemove', resize), { once: true });
  });

  win.addEventListener('mousedown', () => activateWindow(win));
  win.querySelector('.close').onclick = () => closeWindow(win);
  win.querySelector('.minimize').onclick = () => minimizeWindow(win);
  win.querySelector('.maximize').onclick = () => toggleMaximize(win);

  win.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      { label: 'Minimize', onClick: () => minimizeWindow(win) },
      { label: 'Toggle Fullscreen', onClick: () => toggleMaximize(win) },
      { label: 'Close Window', onClick: () => closeWindow(win) }
    ]);
  });
}

function setupTaskbarEntry(win, title) {
  const id = crypto.randomUUID();
  const button = document.createElement('button');
  button.className = 'task-btn';
  button.textContent = title;
  button.onclick = () => {
    if (win.classList.contains('hidden')) {
      win.classList.remove('hidden');
      activateWindow(win);
    } else if (win.classList.contains('active')) {
      minimizeWindow(win);
    } else {
      activateWindow(win);
    }
  };
  taskbarWindows.appendChild(button);
  windows.set(win, { id, button });
}

function activateWindow(win) {
  windows.forEach(({ button }, w) => {
    w.classList.remove('active');
    button.classList.remove('active');
  });
  win.classList.remove('hidden');
  win.style.zIndex = ++zIndex;
  win.classList.add('active');
  windows.get(win)?.button.classList.add('active');
}

function minimizeWindow(win) {
  win.classList.add('hidden');
  win.classList.remove('active');
  windows.get(win)?.button.classList.remove('active');
}

function toggleMaximize(win, force = null) {
  const shouldMax = force ?? !win.classList.contains('maximized');
  if (shouldMax) {
    win.dataset.prev = JSON.stringify({ left: win.style.left, top: win.style.top, width: win.style.width, height: win.style.height });
    win.classList.add('maximized');
  } else {
    win.classList.remove('maximized');
    const prev = JSON.parse(win.dataset.prev || '{}');
    Object.assign(win.style, prev);
  }
}

function closeWindow(win) {
  const task = windows.get(win);
  task?.button.remove();
  windows.delete(win);
  win.remove();
}

function closeAllWindows() {
  [...windows.keys()].forEach(closeWindow);
}

function showContextMenu(x, y, items) {
  contextMenu.innerHTML = '';
  items.forEach(({ label, onClick }) => {
    const item = document.createElement('button');
    item.textContent = label;
    item.onclick = () => {
      onClick();
      hideContextMenu();
    };
    contextMenu.appendChild(item);
  });
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
  contextMenu.classList.remove('hidden');
}

function hideContextMenu() {
  contextMenu.classList.add('hidden');
}

function startClock() {
  const paint = () => {
    clockEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };
  paint();
  setInterval(paint, 1000);
}

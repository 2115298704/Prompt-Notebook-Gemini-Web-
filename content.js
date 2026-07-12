// 初始化创建侧边栏 DOM
function initSidebar() {
  if (document.getElementById('llm-notebook-sidebar')) return;

  // 1. 创建悬浮开关按钮
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'llm-notebook-toggle';
  toggleBtn.innerText = '📖 笔记';
  document.body.appendChild(toggleBtn);

  // 2. 创建侧边栏主体
  const sidebar = document.createElement('div');
  sidebar.id = 'llm-notebook-sidebar';
  sidebar.innerHTML = `
    <div class="sidebar-header">
      <h3>LLM 提示词笔记本</h3>
      <button class="close-btn" id="llm-sidebar-close">✖</button>
    </div>
    <div class="sidebar-content" id="llm-notebook-tree">
      </div>
    <div class="add-zone">
      <input type="text" id="new-notebook-name" placeholder="新建笔记本名称..." />
      <button id="add-notebook-btn" style="width:100%; margin-bottom:10px;">添加笔记本</button>
      
      <select id="notebook-select" style="width:100%; margin-bottom:5px; padding:5px;"></select>
      <input type="text" id="new-note-title" placeholder="新建笔记标题..." />
      <textarea id="new-note-content" rows="3" placeholder="笔记内容（用于向大模型提问）..."></textarea>
      <button id="add-note-btn" style="width:100%;">添加笔记到选定账本</button>
    </div>
  `;
  document.body.appendChild(sidebar);

  // 事件绑定：打开/关闭
  toggleBtn.addEventListener('click', () => sidebar.classList.toggle('open'));
  document.getElementById('llm-sidebar-close').addEventListener('click', () => sidebar.classList.remove('open'));

  // 事件绑定：数据操作
  document.getElementById('add-notebook-btn').addEventListener('click', addNotebook);
  document.getElementById('add-note-btn').addEventListener('click', addNote);

  // 加载数据
  renderNotebooks();
}

// 从 chrome.storage 获取数据并渲染
function renderNotebooks() {
  chrome.storage.local.get({ notebooks: [] }, (data) => {
    const notebooks = data.notebooks;
    const treeContainer = document.getElementById('llm-notebook-tree');
    const selectContainer = document.getElementById('notebook-select');
    
    treeContainer.innerHTML = '';
    selectContainer.innerHTML = '';

    notebooks.forEach((book, bookIdx) => {
      // 填充下拉选择框
      const opt = document.createElement('option');
      opt.value = bookIdx;
      opt.innerText = book.name;
      selectContainer.appendChild(opt);

      // 渲染笔记本目录
      const bookDiv = document.createElement('div');
      bookDiv.className = 'notebook-item';
      bookDiv.innerHTML = `
        <div class="notebook-title">
          <span>📁 ${book.name}</span>
          <button class="action-btn del-book" data-idx="${bookIdx}">删除</button>
        </div>
        <div class="note-list"></div>
      `;

      const noteListDiv = bookDiv.querySelector('.note-list');
      
      // 渲染笔记本下的笔记
      book.notes.forEach((note, noteIdx) => {
        const noteDiv = document.createElement('div');
        noteDiv.className = 'note-item';
        noteDiv.setAttribute('title', '点击复制内容到剪贴板');
        noteDiv.innerHTML = `
          <span>📄 ${note.title}</span>
          <button class="action-btn del-note" data-book="${bookIdx}" data-note="${noteIdx}">❌</button>
        `;
        
        // 点击笔记：复制内容到剪贴板，并尝试填入大模型输入框
        noteDiv.addEventListener('click', (e) => {
          if (e.target.classList.contains('del-note')) return; // 防止触发删除
          navigator.clipboard.writeText(note.content).then(() => {
            alert(`已复制到剪贴板: "${note.title}"，请直接粘贴发送给大模型。`);
            autoFillInput(note.content);
          });
        });

        noteListDiv.appendChild(noteDiv);
      });

      treeContainer.appendChild(bookDiv);
    });

    // 绑定删除事件
    document.querySelectorAll('.del-book').forEach(btn => btn.addEventListener('click', deleteNotebook));
    document.querySelectorAll('.del-note').forEach(btn => btn.addEventListener('click', deleteNote));
  });
}

// 自动填入输入框（针对常见大模型输入框进行适配）
function autoFillInput(text) {
  // 常见大模型的输入框选择器（如 ChatGPT, Claude, Gemini 以及 Gmail）
  const selectors = [
    '#prompt-textarea', // ChatGPT
    '[contenteditable="true"]', // Claude & Gmail 撰写窗口 & Gemini
    'textarea' // 通用兜底
  ];
  
  for (let selector of selectors) {
    const el = document.querySelector(selector);
    if (el) {
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
        el.value = text;
      } else if (el.getAttribute('contenteditable') === 'true') {
        el.innerText = text;
      }
      el.focus();
      break;
    }
  }
}

// 添加笔记本
function addNotebook() {
  const nameInput = document.getElementById('new-notebook-name');
  const name = nameInput.value.trim();
  if (!name) return;

  chrome.storage.local.get({ notebooks: [] }, (data) => {
    const notebooks = data.notebooks;
    notebooks.push({ name: name, notes: [] });
    chrome.storage.local.set({ notebooks }, () => {
      nameInput.value = '';
      renderNotebooks();
    });
  });
}

// 添加笔记
function addNote() {
  const bookIdx = document.getElementById('notebook-select').value;
  const titleInput = document.getElementById('new-note-title');
  const contentInput = document.getElementById('new-note-content');
  
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  
  if (bookIdx === '' || !title || !content) {
    alert('请填写完整的笔记标题和内容，并确保存在笔记本！');
    return;
  }

  chrome.storage.local.get({ notebooks: [] }, (data) => {
    const notebooks = data.notebooks;
    notebooks[bookIdx].notes.push({ title, content });
    chrome.storage.local.set({ notebooks }, () => {
      titleInput.value = '';
      contentInput.value = '';
      renderNotebooks();
    });
  });
}

// 删除笔记本
function deleteNotebook(e) {
  const idx = e.target.getAttribute('data-idx');
  if (!confirm('确定要删除这个笔记本及其下所有笔记吗？')) return;

  chrome.storage.local.get({ notebooks: [] }, (data) => {
    const notebooks = data.notebooks;
    notebooks.splice(idx, 1);
    chrome.storage.local.set({ notebooks }, renderNotebooks);
  });
}

// 删除笔记
function deleteNote(e) {
  const bookIdx = e.target.getAttribute('data-book');
  const noteIdx = e.target.getAttribute('data-note');

  chrome.storage.local.get({ notebooks: [] }, (data) => {
    const notebooks = data.notebooks;
    notebooks[bookIdx].notes.splice(noteIdx, 1);
    chrome.storage.local.set({ notebooks }, renderNotebooks);
  });
}

// 执行初始化
initSidebar();
const STORAGE_KEY = 'career-mentor.settings.v1';
let settings = { apiUrl: '', apiKey: '', model: '' };

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    settings = {
      apiUrl: typeof saved.apiUrl === 'string' ? saved.apiUrl : '',
      apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : '',
      model: typeof saved.model === 'string' ? saved.model : '',
    };
  } catch { settings = { apiUrl: '', apiKey: '', model: '' }; }
}

export const getSettings = () => ({ ...settings });
export const hasSettings = () => Boolean(settings.apiUrl && settings.apiKey && settings.model);

function updateSettings() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* Keep settings for this page load. */ }
  document.dispatchEvent(new CustomEvent('mentor-settings-changed', { detail: { ...settings } }));
}

export function initSettings() {
  readSettings();
  const dialog = document.querySelector('#settings-dialog');
  const app = document.querySelector('#app');
  const updateStatus = () => {
    const button = app.querySelector('#settings-btn');
    if (!button) return;
    button.title = hasSettings() ? 'Settings (API configured)' : 'Settings — API URL, key and model required';
    button.setAttribute('aria-label', button.title);
    button.querySelector('#key-status')?.classList.toggle('ok', hasSettings());
  };
  document.addEventListener('mentor-settings-changed', updateStatus);
  dialog.addEventListener('cancel', event => {
    if (!hasSettings()) event.preventDefault();
  });
  app.addEventListener('click', event => {
    if (event.target.closest('#settings-btn')) openSettings(dialog);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog && hasSettings()) dialog.close();
    if (event.target.closest('#toggle-key')) {
      const input = dialog.querySelector('#set-key');
      input.type = input.type === 'password' ? 'text' : 'password';
      event.target.closest('#toggle-key').textContent = input.type === 'password' ? 'Show' : 'Hide';
    }
    if (event.target.closest('#save-settings')) {
      event.preventDefault();
      const form = dialog.querySelector('form');
      if (!form.reportValidity()) return;
      const apiUrl = dialog.querySelector('#set-url').value.trim();
      try {
        const parsed = new URL(apiUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
      } catch {
        dialog.querySelector('#url-error').textContent = 'Enter a valid HTTP or HTTPS API URL.';
        return;
      }
      settings = {
        apiUrl,
        apiKey: dialog.querySelector('#set-key').value.trim(),
        model: dialog.querySelector('#set-model').value.trim(),
      };
      updateSettings();
      dialog.close('save');
    }
  });
  updateStatus();
  if (!hasSettings()) openSettings(dialog);
}

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function openSettings(dialog) {
  dialog.innerHTML = `<form class="settings-form" method="dialog">
    <h2 id="settings-title">Connect your AI model</h2>
    <p>Enter your API endpoint, personal API key and model name to use Career Mentor. These are saved only in this browser.</p>
    <label class="settings-field"><span>API URL</span><input id="set-url" type="url" required autocomplete="url" spellcheck="false" placeholder="https://api.example.com/v1/chat/completions" value="${escape(settings.apiUrl)}"><small id="url-error" role="alert"></small><small>Use an OpenAI-compatible Chat Completions endpoint that supports JSON responses.</small></label>
    <label class="settings-field"><span>API key</span><span class="settings-input-row"><input id="set-key" type="password" required autocomplete="off" spellcheck="false" placeholder="Paste your API key" value="${escape(settings.apiKey)}"><button type="button" class="button secondary settings-mini" id="toggle-key">Show</button></span></label>
    <label class="settings-field"><span>Model name</span><input id="set-model" required autocomplete="off" spellcheck="false" placeholder="e.g. provider/model-name" value="${escape(settings.model)}"></label>
    <div class="settings-actions"><span class="settings-spacer"></span><button class="button" id="save-settings">Save and continue</button></div>
  </form>`;
  dialog.showModal();
  dialog.querySelector('#set-url').addEventListener('input', () => {
    dialog.querySelector('#url-error').textContent = '';
  });
  dialog.querySelector('#set-url').focus();
}

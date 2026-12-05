// Страница для браузера: регистрация, вход и запросы с JWT-токеном
const output = document.getElementById('output');
const statusBox = document.getElementById('status');

// токен хранится в браузере (localStorage), поэтому после обновления страницы вход сохраняется
let token = localStorage.getItem('token') || '';
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');

function value(id) {
  return document.getElementById(id).value;
}

function showStatus() {
  if (token && currentUser) {
    statusBox.textContent = 'Вы вошли как ' + currentUser.name + ' (' + currentUser.email + '), роль: ' + currentUser.role;
  } else {
    statusBox.textContent = 'Вы не вошли в систему';
  }
}

// отправляет запрос; токен добавляется в заголовок Authorization
async function api(method, url, body, withToken) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (withToken && token) {
    headers['Authorization'] = 'Bearer ' + token;
  }

  const response = await fetch(url, {
    method: method,
    headers: headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  let data;
  try {
    data = await response.json();
  } catch (e) {
    data = null;
  }

  output.textContent = method + ' ' + url + '\n--> ' + response.status + ' ' + response.statusText + '\n\n' + JSON.stringify(data, null, 2);
  return { status: response.status, data: data };
}

document.getElementById('btnRegister').onclick = () => {
  api('POST', '/api/register', {
    name: value('regName'),
    email: value('regEmail'),
    password: value('regPassword')
  });
};

document.getElementById('btnLogin').onclick = async () => {
  const result = await api('POST', '/api/login', {
    email: value('loginEmail'),
    password: value('loginPassword')
  });
  if (result.status === 200) {
    token = result.data.token;
    currentUser = result.data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));
    showStatus();
  }
};

document.getElementById('btnLogout').onclick = () => {
  token = '';
  currentUser = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  showStatus();
  output.textContent = 'Вы вышли: токен удалён из браузера';
};

document.getElementById('btnProfile').onclick = () => api('GET', '/api/profile', undefined, true);
document.getElementById('btnList').onclick = () => api('GET', '/api/students');

document.getElementById('btnToken').onclick = () => {
  output.textContent = token ? 'Токен (JWT):\n\n' + token : 'Токена нет: сначала войдите';
};

document.getElementById('btnAdd').onclick = () => {
  api('POST', '/api/students', { name: value('stName'), email: value('stEmail') }, true);
};

document.getElementById('btnDelete').onclick = () => {
  api('DELETE', '/api/students/' + encodeURIComponent(value('stId')), undefined, true);
};

showStatus();

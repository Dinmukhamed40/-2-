// GET /students - получить список и показать на странице
async function loadStudents() {
  const response = await fetch('/students');
  const students = await response.json();

  const list = document.getElementById('list');
  list.innerHTML = '';

  students.forEach((s) => {
    const li = document.createElement('li');
    li.textContent = s.id + '. ' + s.name + ' ' + (s.surname || '') + ' (' + (s.specialty || '-') + ')';

    const button = document.createElement('button');
    button.textContent = 'Удалить';
    button.onclick = async () => {
      // DELETE /students/:id
      await fetch('/students/' + s.id, { method: 'DELETE' });
      loadStudents();
    };

    li.appendChild(button);
    list.appendChild(li);
  });
}

// POST /students - отправить JSON
document.getElementById('add').onclick = async () => {
  const student = {
    name: document.getElementById('name').value,
    surname: document.getElementById('surname').value,
    specialty: document.getElementById('specialty').value
  };

  const response = await fetch('/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(student)
  });

  if (response.status === 201) {
    document.getElementById('name').value = '';
    document.getElementById('surname').value = '';
    document.getElementById('specialty').value = '';
    loadStudents();
  } else {
    const error = await response.json();
    alert(error.message);
  }
};

loadStudents();

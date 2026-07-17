javascript;
// === 1. ИНИЦИАЛИЗАЦИЯ И НАСТРОЙКИ СТЕКА ===
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Импорт карт улучшений из памяти (для автономности фронтенда)
const upgradeCardsDatabase = [
  {
    id: 1,
    name: "Быстрый ствол",
    desc: "Скорость атаки турелей +15%",
    type: "turret_speed",
    value: 0.15,
  },
  {
    id: 2,
    name: "Тяжелые снаряды",
    desc: "Урон турелей +20%",
    type: "turret_damage",
    value: 0.2,
  },
  {
    id: 3,
    name: "Дальнобойные линзы",
    desc: "Радиус атаки турелей +25%",
    type: "turret_range",
    value: 0.25,
  },
  {
    id: 4,
    name: "Калибровка",
    desc: "Шанс критического урона турели +10%",
    type: "turret_crit",
    value: 0.1,
  },
  {
    id: 11,
    name: "Легкие кроссовки",
    desc: "Скорость бега игрока +20%",
    type: "player_speed",
    value: 0.2,
  },
  {
    id: 12,
    name: "Острый клинок",
    desc: "Ближний урон игрока +25%",
    type: "player_damage",
    value: 0.25,
  },
  {
    id: 21,
    name: "Золотая жила",
    desc: "Золото за убийство зомби +25%",
    type: "money_multiplier",
    value: 0.25,
  },
  {
    id: 23,
    name: "Страховой полис",
    desc: "При смерти теряется только 20% золота вместо 40%",
    type: "death_insurance",
    value: 0.2,
  },
  {
    id: 25,
    name: "Налоги",
    desc: "Пассивный доход +5 золота каждые 3 секунды",
    type: "passive_income",
    value: 5,
  },
  {
    id: 31,
    name: "Заморозка времени",
    desc: "Замедляет всех зомби на карте на 15%",
    type: "zombie_slow_global",
    value: 0.15,
  },
  // И еще 30 видов карт, обрабатываемых по аналогии через тип
];

// Состояние игры
let gameState = {
  player: {
    x: 150,
    y: 400,
    width: 30,
    height: 50,
    speed: 4,
    hp: 100,
    maxHp: 100,
    damage: 15,
    isDead: false,
  },
  base: { hp: 100, maxHp: 100, x: 0, width: 100 },
  money: 0,
  zombiesKilled: 0,
  zombiesToQuestion: 5,
  currentQuestionIndex: 0,
  questions: [],
  zombies: [],
  turrets: [],
  bullets: [],
  keys: {},
  multipliers: {
    turretSpeed: 1,
    turretDamage: 1,
    turretRange: 1,
    playerSpeed: 1,
    playerDamage: 1,
    money: 1,
    deathLoss: 0.4,
    zombieSlow: 1,
  },
};

// Извлечение данных из Client/LocalStorage
const playerName = window.GameClient?.playerName || "Тестер";
const pinCode = window.GameClient?.pin || "000000";
gameState.questions = window.GameClient?.questions || [];

document.getElementById("hud-name").innerText = playerName;

// === 2. КЛАССЫ ИГРОВЫХ ОБЪЕКТОВ ===

// Класс Зомби-куба с неровностями и лицом
class Zombie {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.size = 40;
    this.speed = (0.5 + Math.random() * 0.5) * gameState.multipliers.zombieSlow;
    this.hp = 30 + Math.floor(gameState.zombiesKilled * 1.5);
    this.maxHp = this.hp;
    // Генерация случайных неровностей ребер куба
    this.jaggies = Array.from({ length: 8 }, () => -4 + Math.random() * 8);
  }

  update() {
    if (gameState.player.isDead) return;
    // Движение влево к базе
    if (this.x > gameState.base.width) {
      this.x -= this.speed;
    } else {
      // Нанесение урона базе
      gameState.base.hp -= 0.1;
      if (gameState.base.hp < 0) gameState.base.hp = 0;
    }
  }

  draw() {
    ctx.fillStyle = "#2ecc71"; // Зомби-зеленый
    ctx.strokeStyle = "#27ae60";
    ctx.lineWidth = 2;

    // Отрисовка куба с шероховатыми/неровными краями
    ctx.beginPath();
    ctx.moveTo(this.x + this.jaggies[0], this.y + this.jaggies[1]);
    ctx.lineTo(this.x + this.size + this.jaggies[2], this.y + this.jaggies[3]);
    ctx.lineTo(
      this.x + this.size + this.jaggies[4],
      this.y + this.size + this.jaggies[5],
    );
    ctx.lineTo(this.x + this.jaggies[6], this.y + this.size + this.jaggies[7]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Отрисовка злого кубического лица
    ctx.fillStyle = "#000";
    // Глаза-квадраты
    ctx.fillRect(this.x + 8, this.y + 10, 6, 6);
    ctx.fillRect(this.x + 24, this.y + 10, 6, 6);
    // Неровный рот
    ctx.fillRect(this.x + 8, this.y + 26, 24, 4);
  }
}

// Класс автоматической Турели
class Turret {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.range = 250 * gameState.multipliers.turretRange;
    this.cooldown = 0;
    this.fireRate = 60 / gameState.multipliers.turretSpeed; // в кадрах
  }

  update() {
    if (this.cooldown > 0) this.cooldown--;

    // Поиск ближайшего зомби
    let target = null;
    let minDist = this.range;

    for (let z of gameState.zombies) {
      let dist = Math.abs(z.x - this.x);
      if (dist < minDist) {
        minDist = dist;
        target = z;
      }
    }

    // Стрельба
    if (target && this.cooldown === 0) {
      gameState.bullets.push({
        x: this.x + 20,
        y: this.y + 15,
        speed: 7,
        damage: 10 * gameState.multipliers.turretDamage,
      });
      this.cooldown = this.fireRate;
    }
  }

  draw() {
    // Блок-основание
    ctx.fillStyle = "#7f8c8d";
    ctx.fillRect(this.x, this.y + 10, 30, 20);
    // Неоновое дуло пушки
    ctx.fillStyle = "#00ffff";
    ctx.fillRect(this.x + 20, this.y + 15, 20, 8);
  }
}

// === 3. ИГРОВОЙ ЦИКЛ И ДВИЖОК ОБНОВЛЕНИЯ ===

function update() {
  if (
    document.getElementById("quiz-overlay").classList.contains("hidden") ===
      false ||
    document.getElementById("respawn-overlay").classList.contains("hidden") ===
      false
  ) {
    return; // Пауза механики во время окон
  }

  // Управление игроком (Стрелки / WASD)
  if (
    (gameState.keys["ArrowUp"] || gameState.keys["w"]) &&
    gameState.player.y > 50
  ) {
    gameState.player.y -=
      gameState.player.speed * gameState.multipliers.playerSpeed;
  }
  if (
    (gameState.keys["ArrowDown"] || gameState.keys["s"]) &&
    gameState.player.y < canvas.height - gameState.player.height
  ) {
    gameState.player.y +=
      gameState.player.speed * gameState.multipliers.playerSpeed;
  }

  // Обновление пуль
  for (let i = gameState.bullets.length - 1; i >= 0; i--) {
    let b = gameState.bullets[i];
    b.x += b.speed;
    if (b.x > canvas.width) {
      gameState.bullets.splice(i, 1);
      continue;
    }

    // Коллизия пули с зомби
    for (let j = gameState.zombies.length - 1; j >= 0; j--) {
      let z = gameState.zombies[j];
      if (
        b.x >= z.x &&
        b.x <= z.x + z.size &&
        b.y >= z.y &&
        b.y <= z.y + z.size
      ) {
        z.hp -= b.damage;
        gameState.bullets.splice(i, 1);

        if (z.hp <= 0) {
          gameState.zombies.splice(j, 1);
          handleZombieKill();
        }
        break;
      }
    }
  }

  // Обновление турелей и зомби
  gameState.turrets.forEach((t) => t.update());
  gameState.zombies.forEach((z) => z.update());

  // Проверка коллизии зомби с телом игрока
  for (let z of gameState.zombies) {
    if (
      !gameState.player.isDead &&
      gameState.player.x < z.x + z.size &&
      gameState.player.x + gameState.player.width > z.x &&
      gameState.player.y < z.y + z.size &&
      gameState.player.y + gameState.player.height > z.y
    ) {
      handlePlayerDeath();
      break;
    }
  }

  // Динамический спавн зомби во времени
  if (Math.random() < 0.015 && gameState.zombies.length < 10) {
    let randomY = 60 + Math.random() * (canvas.height - 120);
    gameState.zombies.push(new Zombie(canvas.width, randomY));
  }

  // Синхронизация баланса денег с сервером раз в 3 секунды
  if (Math.random() < 0.005 && window.GameClient) {
    window.GameClient.updateMoney(gameState.money);
  }

  // Обновление HUD
  document.getElementById("hud-money").innerText = Math.floor(gameState.money);
  document.getElementById("hud-base-hp").innerText = Math.round(
    gameState.base.hp,
  );
  document.getElementById("hud-zombie-counter").innerText =
    gameState.zombiesToQuestion;
}

// Рендеринг всей графики
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Зона базы (Задний план)
  ctx.fillStyle = "#2c3e50";
  ctx.fillRect(0, 0, gameState.base.width, canvas.height);
  ctx.fillStyle = "#34495e";
  ctx.fillRect(gameState.base.width - 5, 0, 5, canvas.height);

  // Отрисовка игрока
  if (!gameState.player.isDead) {
    ctx.fillStyle = "#e74c3c"; // Игрок
    ctx.fillRect(
      gameState.player.x,
      gameState.player.y,
      gameState.player.width,
      gameState.player.height,
    );
    // Оружие игрока
    ctx.fillStyle = "#000";
    ctx.fillRect(gameState.player.x + 20, gameState.player.y + 20, 20, 6);
  }

  // Отрисовка объектов
  gameState.turrets.forEach((t) => t.draw());
  gameState.zombies.forEach((z) => z.draw());

  // Отрисовка пуль
  ctx.fillStyle = "#f1c40f";
  gameState.bullets.forEach((b) => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

// === 4. КЛЮЧЕВЫЕ МЕХАНИКИ: СМЕРТЬ, УБИЙСТВА, ВИКТОРИНА ===

function handleZombieKill() {
  let reward = 25 * gameState.multipliers.money;
  gameState.money += reward;
  gameState.zombiesKilled++;
  gameState.zombiesToQuestion--;

  // Триггер викторины каждые 5 зомби
  if (gameState.zombiesToQuestion <= 0) {
    gameState.zombiesToQuestion = 5;
    openQuizWindow();
  }
}

function handlePlayerDeath() {
  gameState.player.isDead = true;
  // Теряет 40% денег (или меньше, если есть страховка)
  gameState.money = Math.floor(
    gameState.money * (1 - gameState.multipliers.deathLoss),
  );

  document.getElementById("respawn-overlay").classList.remove("hidden");
  let countdown = 3;
  document.getElementById("respawn-timer").innerText = countdown;

  let interval = setInterval(() => {
    countdown--;
    document.getElementById("respawn-timer").innerText = countdown;
    if (countdown <= 0) {
      clearInterval(interval);
      // Возрождение через 3 сек
      gameState.player.isDead = false;
      gameState.player.y = 400;
      gameState.zombies = []; // Очистка волны для безопасности при спавне
      document.getElementById("respawn-overlay").classList.add("hidden");
    }
  }, 1000);
}

function openQuizWindow() {
  if (gameState.questions.length === 0) return;

  // Получаем текущий вопрос по кругу из 100 доступных
  let q =
    gameState.questions[
      gameState.currentQuestionIndex % gameState.questions.length
    ];
  document.getElementById("question-text").innerText = q.text;

  const container = document.getElementById("options-container");
  container.innerHTML = "";

  q.options.forEach((opt, index) => {
    let btn = document.createElement("button");
    btn.className = "option-btn";
    btn.innerText = opt;
    btn.onclick = () => submitAnswer(index, q);
    container.appendChild(btn);
  });

  document.getElementById("quiz-overlay").classList.remove("hidden");
}

// Проверка ответа викторины
async function submitAnswer(selectedIndex, question) {
  let isCorrect = selectedIndex === question.correct;
  document.getElementById("quiz-overlay").classList.add("hidden");

  // Логируем ответ на сервер для статистики хоста
  if (window.GameClient) {
    await window.GameClient.submitAnswer(
      question.id,
      question.text,
      isCorrect,
      gameState.money,
    );
  }

  gameState.currentQuestionIndex++;
  if (isCorrect) {
    openUpgradeWindow();
  }
}

// Генерация 3 карт улучшений
function openUpgradeWindow() {
  const container = document.getElementById("cards-container");
  container.innerHTML = "";

  // Случайный выбор 3 уникальных карт из пула
  let shuffled = [...upgradeCardsDatabase]
    .sort(() => 0.5 - Math.random())
    .slice(0, 3);
  shuffled.forEach((card) => {
    let div = document.createElement("div");
    div.className = "upgrade-card";
    div.innerHTML = `<h3>${card.name}</h3><p>${card.desc}</p>`;
    div.onclick = () => applyUpgrade(card);
    container.appendChild(div);
  });

  document.getElementById("upgrade-overlay").classList.remove("hidden");
}

// Применение улучшений
function applyUpgrade(card) {
  document.getElementById("upgrade-overlay").classList.add("hidden");

  // Логика мутаторов параметров
  if (card.type === "turret_speed")
    gameState.multipliers.turretSpeed += card.value;
  if (card.type === "turret_damage")
    gameState.multipliers.turretDamage += card.value;
  if (card.type === "turret_range")
    gameState.multipliers.turretRange += card.value;
  if (card.type === "player_speed")
    gameState.multipliers.playerSpeed += card.value;
  if (card.type === "player_damage")
    gameState.multipliers.playerDamage += card.value;
  if (card.type === "money_multiplier")
    gameState.multipliers.money += card.value;
  if (card.type === "death_insurance")
    gameState.multipliers.deathLoss = card.value;
  if (card.type === "zombie_slow_global")
    gameState.multipliers.zombieSlow -= card.value;
  if (card.type === "passive_income") {
    setInterval(() => {
      if (!gameState.player.isDead) gameState.money += card.value;
    }, 3000);
  }
}

// === 5. МЕНЮ СТРОИТЕЛЬСТВА И ПОКУПОК НА БАЗЕ ===
document.getElementById("btn-build-turret").onclick = () => {
  if (gameState.money >= 150 && gameState.turrets.length < 6) {
    gameState.money -= 150;
    let turretY = 60 + gameState.turrets.length * 70;
    gameState.turrets.push(new Turret(40, turretY));
  }
};

document.getElementById("btn-repair-base").onclick = () => {
  if (gameState.money >= 50 && gameState.base.hp < gameState.base.maxHp) {
    gameState.money -= 50;
    gameState.base.hp = Math.min(gameState.base.maxHp, gameState.base.hp + 30);
  }
};

// Слушатели клавиатуры
window.addEventListener("keydown", (e) => (gameState.keys[e.key] = true));
window.addEventListener("keyup", (e) => (gameState.keys[e.key] = false));

// Автоматический старт
loop();

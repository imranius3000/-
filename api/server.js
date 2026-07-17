// api/server.js
import { getRandomQuestions } from "./questions.js";

// Используем глобальный объект Node.js, чтобы сохранить данные между вызовами функций на Vercel (в рамках одной сессии контейнера)
global.rooms = global.rooms || {};

export default async function handler(req, res) {
  // Настройка CORS заголовков, чтобы клиент мог делать запросы с любого адреса
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // Обработка предварительного запроса (Preflight)
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Разрешены только POST-запросы" });
  }

  const {
    action,
    pin,
    playerName,
    questionId,
    questionText,
    isCorrect,
    money,
  } = req.body;

  try {
    // 1. СОЗДАНИЕ КОМНАТЫ ВЕДУЩИМ (ХОСТОМ)
    if (action === "createRoom") {
      const newPin = Math.floor(100000 + Math.random() * 900000).toString(); // 6-значный PIN

      global.rooms[newPin] = {
        players: {},
        questions: getRandomQuestions(100), // Получаем 100 вопросов (60% легких, 40% сложных)
        stats: {
          failedQuestions: {}, // Хранит ID вопроса и количество ошибок на нем
          questionTexts: {}, // Хранит текст вопроса по его ID, чтобы хост мог его отобразить
          totalAnswers: 0,
        },
      };

      return res.status(200).json({ pin: newPin });
    }

    // 2. ВХОД ИГРОКА В ЛОББИ ПО PIN-КОДУ
    if (action === "joinRoom") {
      if (!pin || !global.rooms[pin]) {
        return res
          .status(404)
          .json({ error: "Комната не найдена! Проверьте PIN-код." });
      }
      if (!playerName || playerName.trim() === "") {
        return res
          .status(400)
          .json({ error: "Имя игрока не может быть пустым" });
      }

      const room = global.rooms[pin];

      // Если игрок с таким именем уже есть, не перезаписываем его, а возвращаем успех (для переподключения)
      if (!room.players[playerName]) {
        room.players[playerName] = {
          money: 0,
          correctCount: 0,
          totalCount: 0,
          dead: false,
        };
      }

      return res.status(200).json({
        success: true,
        questions: room.questions,
      });
    }

    // 3. ОТПРАВКА ОТВЕТА НА ВОПРОС (ДЛЯ СТАТИСТИКИ) И ОБНОВЛЕНИЕ ДЕНЕГ
    if (action === "submitAnswer") {
      const room = global.rooms[pin];
      if (!room) return res.status(404).json({ error: "Комната не найдена" });

      const player = room.players[playerName];
      if (!player)
        return res.status(404).json({ error: "Игрок не найден в комнате" });

      // Обновляем статистику ответов игрока
      player.totalCount += 1;
      if (isCorrect) {
        player.correctCount += 1;
      } else {
        // Логируем ошибку для экрана хоста
        room.stats.failedQuestions[questionId] =
          (room.stats.failedQuestions[questionId] || 0) + 1;
        room.stats.questionTexts[questionId] = questionText; // Запоминаем текст вопроса
      }

      // Обновляем текущий баланс игрока на сервере
      player.money = money;
      room.stats.totalAnswers += 1;

      return res.status(200).json({ success: true });
    }

    // 4. СИНХРОНИЗАЦИЯ СОСТОЯНИЯ (Игрок шлет свои деньги, пока играет, чтобы хост видел это в реальном времени)
    if (action === "updateMoney") {
      const room = global.rooms[pin];
      if (!room) return res.status(404).json({ error: "Комната не найдена" });

      const player = room.players[playerName];
      if (player) {
        player.money = money;
      }
      return res.status(200).json({ success: true });
    }

    // 5. ПОЛУЧЕНИЕ ДАННЫХ ДЛЯ ЭКРАНА ВЕДУЩЕГО (ОБНОВЛЕНИЕ СТАТИСТИКИ)
    if (action === "getStats") {
      const room = global.rooms[pin];
      if (!room)
        return res
          .status(404)
          .json({ error: "Активная игра с таким PIN не найдена" });

      // Ищем самый проблемный вопрос (где больше всего ошибок)
      let worstQuestionId = null;
      let maxErrors = 0;

      for (const qId in room.stats.failedQuestions) {
        if (room.stats.failedQuestions[qId] > maxErrors) {
          maxErrors = room.stats.failedQuestions[qId];
          worstQuestionId = qId;
        }
      }

      const worstQuestionText = worstQuestionId
        ? room.stats.questionTexts[worstQuestionId]
        : "Ошибок пока нет!";

      // Формируем список игроков с их % правильных ответов и деньгами
      const playersList = Object.keys(room.players).map((name) => {
        const p = room.players[name];
        const percent =
          p.totalCount > 0
            ? Math.round((p.correctCount / p.totalCount) * 100)
            : 0;
        return {
          name: name,
          money: p.money,
          correctPercent: percent,
        };
      });

      // Сортируем игроков по количеству добытых денег (Побеждает тот, кто добыл больше всех)
      playersList.sort((a, b) => b.money - a.money);

      return res.status(200).json({
        players: playersList,
        worstQuestion: worstQuestionText,
        totalErrorsOnWorst: maxErrors,
      });
    }

    return res.status(400).json({ error: "Неизвестное действие (action)" });
  } catch (error) {
    console.error("Ошибка сервера:", error);
    return res.status(500).json({ error: "Внутренняя ошибка сервера" });
  }
}

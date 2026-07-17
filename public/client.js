// public/client.js

// URL вашего сервера на Vercel (после деплоя замените на реальный адрес, например: 'https://vercel.app')
const API_URL = "/api/server";

/**
 * Вспомогательная функция для отправки POST-запросов на сервер
 */
async function sendRequest(data) {
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Ошибка сервера");
    }
    return result;
  } catch (error) {
    console.error("Ошибка сети/запроса:", error);
    alert(error.message);
    throw error;
  }
}

/**
 * Объект управления сетевым клиентом игры
 */
window.GameClient = {
  // Данные текущей сессии
  pin: localStorage.getItem("game_pin") || "",
  playerName: localStorage.getItem("player_name") || "",
  questions: JSON.parse(localStorage.getItem("game_questions")) || [],

  /**
   * Создать новую комнату (Вызывается на host.html)
   */
  async createRoom() {
    const data = await sendRequest({ action: "createRoom" });
    if (data.pin) {
      this.pin = data.pin;
      localStorage.setItem("game_pin", this.pin);
      return this.pin;
    }
  },

  /**
   * Подключиться к комнате по PIN-коду (Вызывается на index.html)
   */
  async joinRoom(pin, playerName) {
    const data = await sendRequest({
      action: "joinRoom",
      pin: pin,
      playerName: playerName,
    });

    if (data.success) {
      this.pin = pin;
      this.playerName = playerName;
      this.questions = data.questions;

      // Сохраняем в браузер, чтобы game.html и index.html имели доступ
      localStorage.setItem("game_pin", pin);
      localStorage.setItem("player_name", playerName);
      localStorage.setItem("game_questions", JSON.stringify(data.questions));
      return true;
    }
    return false;
  },

  /**
   * Отправить ответ на вопрос для статистики хоста
   * @param {number} questionId - ID вопроса из базы
   * @param {string} questionText - Текст вопроса
   * @param {boolean} isCorrect - Правильно ли ответил игрок
   * @param {number} currentMoney - Текущие деньги игрока в игре после ответа
   */
  async submitAnswer(questionId, questionText, isCorrect, currentMoney) {
    return await sendRequest({
      action: "submitAnswer",
      pin: this.pin,
      playerName: this.playerName,
      questionId: questionId,
      questionText: questionText,
      isCorrect: isCorrect,
      money: currentMoney,
    });
  },

  /**
   * Регулярно отправлять баланс денег на сервер, пока игрок уничтожает зомби
   * @param {number} currentMoney - Сколько денег у игрока прямо сейчас
   */
  async updateMoney(currentMoney) {
    return await sendRequest({
      action: "updateMoney",
      pin: this.pin,
      playerName: this.playerName,
      money: currentMoney,
    });
  },

  /**
   * Получить полную статистику для экрана ведущего (Вызывается по таймеру на host.html)
   */
  async getStats() {
    if (!this.pin) return null;
    return await sendRequest({
      action: "getStats",
      pin: this.pin,
    });
  },

  /**
   * Сбросить данные сессии при выходе из игры
   */
  leaveRoom() {
    this.pin = "";
    this.playerName = "";
    this.questions = [];
    localStorage.removeItem("game_pin");
    localStorage.removeItem("player_name");
    localStorage.removeItem("game_questions");
  },
};

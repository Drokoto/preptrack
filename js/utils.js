/**
 * Утилиты: расчёт дат, форматирование дедлайнов, статусы, цвета процедур.
 */
var Utils = (function () {

  /**
   * Генерирует уникальный ID.
   */
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
  }

  /**
   * Вычисляет абсолютную дату шага по дате процедуры и смещению в часах.
   */
  function calcStepDate(procedureDateISO, offsetHours) {
    var d = new Date(procedureDateISO);
    d.setTime(d.getTime() + offsetHours * 3600 * 1000);
    return d;
  }

  /**
   * Склонение числительных для русского языка.
   * pluralize(5, 'день', 'дня', 'дней') → 'дней'
   */
  function pluralize(n, one, few, many) {
    var abs = Math.abs(n);
    var mod10 = abs % 10;
    var mod100 = abs % 100;
    if (mod100 >= 11 && mod100 <= 19) return many;
    if (mod10 === 1) return one;
    if (mod10 >= 2 && mod10 <= 4) return few;
    return many;
  }

  /**
   * Форматирует смещение в часах человекочитаемо: «за 3 дня» / «за 12 часов».
   */
  function formatOffsetLabel(offsetHours) {
    var absH = Math.abs(Number(offsetHours) || 0);
    if (absH >= 24 && absH % 24 === 0) {
      var days = absH / 24;
      return 'за ' + days + ' ' + pluralize(days, 'день', 'дня', 'дней');
    }
    return 'за ' + absH + ' ' + pluralize(absH, 'час', 'часа', 'часов');
  }

  /**
   * Форматирует относительный дедлайн.
   * Возвращает объект { text, status }
   * status: 'done' | 'overdue' | 'soon' | 'normal'
   */
  function formatDeadline(stepDate, isDone) {
    if (isDone) {
      return { text: 'Выполнено ✓', status: 'done' };
    }

    var now = new Date();
    var diff = stepDate.getTime() - now.getTime();
    var absDiff = Math.abs(diff);

    var totalMinutes = Math.floor(absDiff / 60000);
    var totalHours = Math.floor(absDiff / 3600000);
    var totalDays = Math.floor(absDiff / 86400000);

    var text;
    if (diff < 0) {
      if (totalDays > 0) {
        text = 'просрочено на ' + totalDays + ' ' + pluralize(totalDays, 'день', 'дня', 'дней');
      } else if (totalHours > 0) {
        text = 'просрочено на ' + totalHours + ' ' + pluralize(totalHours, 'час', 'часа', 'часов');
      } else {
        var overMins = Math.max(1, totalMinutes);
        text = 'просрочено на ' + overMins + ' ' + pluralize(overMins, 'минуту', 'минуты', 'минут');
      }
      return { text: text, status: 'overdue' };
    }

    var isSoon = diff < 24 * 3600000;
    var status = isSoon ? 'soon' : 'normal';

    if (totalDays > 0) {
      text = 'через ' + totalDays + ' ' + pluralize(totalDays, 'день', 'дня', 'дней');
    } else if (totalHours > 0) {
      text = 'через ' + totalHours + ' ' + pluralize(totalHours, 'час', 'часа', 'часов');
    } else {
      var mins = Math.max(1, totalMinutes);
      text = 'через ' + mins + ' ' + pluralize(mins, 'минуту', 'минуты', 'минут');
    }

    return { text: text, status: status };
  }

  /**
   * Вычисляет общий статус подготовки: 'green', 'yellow', 'red'
   */
  function calcPrepStatus(steps, procedureDateISO, completedSteps, gender) {
    var now = new Date();
    var filtered = filterStepsByGender(steps, gender);
    var hasOverdue = false;
    var hasSoon = false;

    for (var i = 0; i < filtered.length; i++) {
      var step = filtered[i];
      var idx = steps.indexOf(step);
      if (completedSteps && completedSteps[idx]) continue;

      var stepDate = calcStepDate(procedureDateISO, step.offsetHours);
      var diff = stepDate.getTime() - now.getTime();

      if (diff < 0) {
        hasOverdue = true;
      } else if (diff < 24 * 3600000) {
        hasSoon = true;
      }
    }

    if (hasOverdue) return 'red';
    if (hasSoon) return 'yellow';
    return 'green';
  }

  /**
   * Фильтрует шаги по полу.
   */
  function filterStepsByGender(steps, gender) {
    if (!Array.isArray(steps)) return [];
    if (gender === 'all') return steps;
    return steps.filter(function (s) {
      return s.gender === 'all' || s.gender === gender;
    });
  }

  var MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  var MONTHS_NOM = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];

  function formatDateRu(date) {
    var d = new Date(date);
    var day = d.getDate();
    var month = MONTHS_GEN[d.getMonth()];
    var year = d.getFullYear();
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return day + ' ' + month + ' ' + year + ', ' + hh + ':' + mm;
  }

  function formatDateShort(date) {
    var d = new Date(date);
    var day = d.getDate();
    var month = MONTHS_GEN[d.getMonth()];
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return day + ' ' + month + ', ' + hh + ':' + mm;
  }

  function formatMonthYear(year, month) {
    return MONTHS_NOM[month] + ' ' + year;
  }

  /**
   * Поиск процедуры по id (включая скрытые — чтобы старые подготовки не ломались).
   */
  function findProcedure(procId) {
    var list = (typeof Storage !== 'undefined' && Storage.getProcedures) ? Storage.getProcedures() : PROCEDURES;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === procId) return list[i];
    }
    return null;
  }

  /**
   * Возвращает только опубликованные (не скрытые) процедуры для создания новой подготовки.
   */
  function getVisibleProcedures() {
    var list = Storage.getProcedures();
    return list.filter(function (p) { return !p.hidden; });
  }

  /**
   * Возвращает цветовую схему процедуры для календаря и меток.
   */
  function getProcedureColor(proc) {
    var palette = (typeof PROCEDURE_COLORS !== 'undefined' && PROCEDURE_COLORS.length)
      ? PROCEDURE_COLORS
      : [{ id: 'blue', hex: '#0EA5E9', bg: '#E0F2FE', text: '#0C4A6E', label: 'Синий' }];

    if (proc && proc.color) {
      for (var i = 0; i < palette.length; i++) {
        if (palette[i].id === proc.color || palette[i].hex === proc.color) {
          return {
            id: palette[i].id,
            dot: palette[i].hex,
            bg: palette[i].bg,
            text: palette[i].text,
            label: palette[i].label
          };
        }
      }
    }

    // Детерминированный выбор по id процедуры
    var hash = 0;
    var str = (proc && proc.id) ? proc.id : 'default';
    for (var c = 0; c < str.length; c++) {
      hash = (hash * 31 + str.charCodeAt(c)) % palette.length;
    }
    var picked = palette[Math.abs(hash) % palette.length];
    return {
      id: picked.id,
      dot: picked.hex,
      bg: picked.bg,
      text: picked.text,
      label: picked.label
    };
  }

  return {
    generateId: generateId,
    calcStepDate: calcStepDate,
    pluralize: pluralize,
    formatOffsetLabel: formatOffsetLabel,
    formatDeadline: formatDeadline,
    calcPrepStatus: calcPrepStatus,
    filterStepsByGender: filterStepsByGender,
    formatDateRu: formatDateRu,
    formatDateShort: formatDateShort,
    formatMonthYear: formatMonthYear,
    findProcedure: findProcedure,
    getVisibleProcedures: getVisibleProcedures,
    getProcedureColor: getProcedureColor,
    MONTHS_GEN: MONTHS_GEN,
    MONTHS_NOM: MONTHS_NOM
  };
})();

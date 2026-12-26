/**
 * Главная логика SPA PrepTrack:
 * - Навигация по 4 экранам (Главная, Создать, Карточка подготовки, Кабинет модератора)
 * - Левая панель советов в стиле экранов загрузки из игр + сводка ближайшей цели
 * - Общий и персональный календари, чек-лист, автообновление и модальные окна
 */
(function () {
  'use strict';

  // ═══════════ DOM-элементы ═══════════
  var logoHome      = document.getElementById('logo-home');
  var btnHome       = document.getElementById('btn-home');
  var btnCreate     = document.getElementById('btn-create');
  var btnModerator  = document.getElementById('btn-moderator');
  var btnBack       = document.getElementById('btn-back');
  var genderSel     = document.getElementById('gender-select');

  var screenHome      = document.getElementById('screen-home');
  var screenCreate    = document.getElementById('screen-create');
  var screenDetail    = document.getElementById('screen-detail');
  var screenModerator = document.getElementById('screen-moderator');

  var homeContent      = document.getElementById('home-content');
  var detailContent    = document.getElementById('detail-content');
  var moderatorContent = document.getElementById('moderator-content');

  var procSelect   = document.getElementById('proc-select');
  var procMeta     = document.getElementById('proc-meta');
  var procDesc     = document.getElementById('proc-desc');
  var procDate     = document.getElementById('proc-date');
  var procTime     = document.getElementById('proc-time');
  var previewCard  = document.getElementById('preview-card');
  var previewList  = document.getElementById('preview-list');
  var btnSubmit    = document.getElementById('btn-submit');

  // Виджет советов слева
  var tipBox      = document.getElementById('tip-box');
  var tipBody     = document.getElementById('tip-body');
  var tipBadge    = document.getElementById('tip-badge');
  var tipCat      = document.getElementById('tip-cat');
  var tipTitle    = document.getElementById('tip-title');
  var tipText     = document.getElementById('tip-text');
  var tipTimerBar = document.getElementById('tip-timer-bar');
  var tipCounter  = document.getElementById('tip-counter');
  var tipPrevBtn  = document.getElementById('tip-prev');
  var tipRandBtn  = document.getElementById('tip-random');
  var tipNextBtn  = document.getElementById('tip-next');
  var questBox    = document.getElementById('quest-box');

  // Модальное окно и уведомления
  var modalOverlay = document.getElementById('modal-overlay');
  var modalIcon    = document.getElementById('modal-icon');
  var modalTitle   = document.getElementById('modal-title');
  var modalText    = document.getElementById('modal-text');
  var modalCancel  = document.getElementById('modal-cancel');
  var modalConfirm = document.getElementById('modal-confirm');
  var toastWrap    = document.getElementById('toast-container');

  // ═══════════ Состояние приложения ═══════════
  var currentScreen = 'home';
  var currentPrepId = null;
  var modalActionCallback = null;

  // Мини-календарь внутри карточки подготовки
  var calendarMonth  = null;
  var calendarYear   = null;
  var selectedCalDay = null;

  // Главный календарь на главной
  var homeCalMonth    = null;
  var homeCalYear     = null;
  var homeSelectedDay = null;

  // Виджет советов (game loading screen tips)
  var TIP_DURATION_MS = 10000;
  var tipIndex        = 0;
  var tipElapsedMs    = 0;
  var tipPaused       = false;
  var tipInterval     = null;

  // Кабинет модератора
  var modTab       = 'procedures'; // 'procedures' | 'tips'
  var modFilter    = 'all';        // 'all' | 'visible' | 'hidden'
  var modSearch    = '';
  var editingProc  = null;
  var editingTip   = null;
  var modFormError = '';

  var refreshTimer = null;

  // ═══════════ Инициализация ═══════════
  function init() {
    Storage.getProcedures();
    genderSel.value = Storage.getGender();

    populateProcedureSelect();

    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var dd = String(today.getDate()).padStart(2, '0');
    procDate.setAttribute('min', yyyy + '-' + mm + '-' + dd);

    // Навигация
    logoHome.addEventListener('click', function () { navigate('home'); });
    btnHome.addEventListener('click', function () { navigate('home'); });
    btnCreate.addEventListener('click', function () { navigate('create'); });
    btnModerator.addEventListener('click', function () { navigate('moderator'); });
    btnBack.addEventListener('click', function () { navigate('home'); });

    // Форма и фильтр пола
    genderSel.addEventListener('change', onGenderChange);
    procSelect.addEventListener('change', onFormChange);
    procDate.addEventListener('change', onFormChange);
    procTime.addEventListener('change', onFormChange);
    btnSubmit.addEventListener('click', onSubmit);

    // Модальное окно
    modalCancel.addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', function (e) {
      if (e.target === modalOverlay) closeModal();
    });
    modalConfirm.addEventListener('click', function () {
      var cb = modalActionCallback;
      closeModal();
      if (typeof cb === 'function') cb();
    });

    // Запуск советов и стартового экрана
    initTipsWidget();
    navigate('home', null, true);
    startRefreshTimer();
  }

  // ═══════════ Заполнение выпадающего списка процедур ═══════════
  function populateProcedureSelect(keepValue) {
    var prev = keepValue ? procSelect.value : '';
    var visible = Utils.getVisibleProcedures();

    // Группируем по категориям
    var groups = {};
    var order = [];
    for (var i = 0; i < visible.length; i++) {
      var cat = visible[i].category || 'Общие процедуры';
      if (!groups[cat]) {
        groups[cat] = [];
        order.push(cat);
      }
      groups[cat].push(visible[i]);
    }

    var html = '<option value="">— Выберите процедуру (' + visible.length + ') —</option>';
    for (var g = 0; g < order.length; g++) {
      var catName = order[g];
      html += '<optgroup label="' + escHtml(catName) + '">';
      for (var p = 0; p < groups[catName].length; p++) {
        var proc = groups[catName][p];
        html += '<option value="' + escAttr(proc.id) + '">' + escHtml(proc.name) + '</option>';
      }
      html += '</optgroup>';
    }
    procSelect.innerHTML = html;

    if (prev && Utils.findProcedure(prev) && !Utils.findProcedure(prev).hidden) {
      procSelect.value = prev;
    }
  }

  // ═══════════ Виджет советов слева (как в играх при загрузке локаций) ═══════════
  function getActiveTips() {
    var all = Storage.getTips();
    return all.filter(function (t) { return t.active !== false; });
  }

  function initTipsWidget() {
    var active = getActiveTips();
    if (active.length > 0) {
      tipIndex = Math.floor(Math.random() * active.length);
    }
    renderTip(false);

    tipPrevBtn.addEventListener('click', function () {
      stepTip(-1);
    });
    tipNextBtn.addEventListener('click', function () {
      stepTip(1);
    });
    tipRandBtn.addEventListener('click', function () {
      rollRandomTip();
    });

    tipBox.addEventListener('mouseenter', function () {
      tipPaused = true;
      tipBox.classList.add('tip-box--paused');
    });
    tipBox.addEventListener('mouseleave', function () {
      tipPaused = false;
      tipBox.classList.remove('tip-box--paused');
    });

    if (tipInterval) clearInterval(tipInterval);
    tipInterval = setInterval(function () {
      if (tipPaused) return;
      var list = getActiveTips();
      if (list.length <= 1) {
        tipTimerBar.style.width = '0%';
        return;
      }
      tipElapsedMs += 100;
      if (tipElapsedMs >= TIP_DURATION_MS) {
        stepTip(1);
      } else {
        var pct = Math.min(100, (tipElapsedMs / TIP_DURATION_MS) * 100);
        tipTimerBar.style.width = pct + '%';
      }
    }, 100);
  }

  function stepTip(delta) {
    var list = getActiveTips();
    if (list.length === 0) {
      renderTip(false);
      return;
    }
    tipIndex = (tipIndex + delta + list.length) % list.length;
    tipElapsedMs = 0;
    tipTimerBar.style.width = '0%';
    renderTip(true);
  }

  function rollRandomTip() {
    var list = getActiveTips();
    if (list.length <= 1) {
      stepTip(1);
      return;
    }
    var next = tipIndex;
    var guard = 0;
    while (next === tipIndex && guard < 10) {
      next = Math.floor(Math.random() * list.length);
      guard++;
    }
    tipIndex = next;
    tipElapsedMs = 0;
    tipTimerBar.style.width = '0%';
    renderTip(true);
  }

  function renderTip(animate) {
    var list = getActiveTips();
    if (list.length === 0) {
      tipBadge.textContent = '💡 СОВЕТ';
      tipCat.textContent = 'Пауза';
      tipTitle.textContent = 'Советы временно отключены';
      tipText.textContent = 'Модератор скрыл все карточки советов. Включить или добавить новые можно в кабинете модератора.';
      tipCounter.textContent = '0 / 0';
      tipTimerBar.style.width = '0%';
      return;
    }

    if (tipIndex >= list.length || tipIndex < 0) {
      tipIndex = 0;
    }

    var item = list[tipIndex];
    var numStr = String(tipIndex + 1).padStart(2, '0');

    if (animate) {
      tipBody.classList.remove('tip-box__body--anim');
      void tipBody.offsetWidth;
      tipBody.classList.add('tip-box__body--anim');
    }

    tipBadge.textContent = '💡 СОВЕТ #' + numStr;
    tipCat.textContent = item.category || 'Подготовка';
    tipTitle.textContent = item.title;
    tipText.textContent = item.text;
    tipCounter.textContent = (tipIndex + 1) + ' из ' + list.length;
  }

  // ═══════════ Мини-блок «Ближайший ориентир» под советами ═══════════
  function renderQuestBox() {
    var preps = Storage.getPreps();
    var gender = Storage.getGender();

    if (preps.length === 0) {
      questBox.innerHTML =
        '<div class="quest-box__head">' +
          '<span class="quest-box__tag">🎯 АКТИВНЫЙ МАРШРУТ</span>' +
        '</div>' +
        '<p class="quest-box__empty">Нет активных подготовок. Создайте план, чтобы отслеживать ближайшие шаги.</p>' +
        '<button type="button" class="quest-box__link" id="quest-create-btn">＋ Создать подготовку →</button>';
      var cBtn = document.getElementById('quest-create-btn');
      if (cBtn) cBtn.addEventListener('click', function () { navigate('create'); });
      return;
    }

    // Ищем самый срочный невыполненный шаг среди всех подготовок
    var urgent = null;
    var totalPending = 0;

    for (var i = 0; i < preps.length; i++) {
      var prep = preps[i];
      var proc = Utils.findProcedure(prep.procedureId);
      if (!proc) continue;

      var filtered = Utils.filterStepsByGender(proc.steps, gender);
      for (var s = 0; s < filtered.length; s++) {
        var step = filtered[s];
        var origIdx = proc.steps.indexOf(step);
        if (prep.completed && prep.completed[origIdx]) continue;

        totalPending++;
        var sd = Utils.calcStepDate(prep.dateTime, step.offsetHours);
        var diff = sd.getTime() - Date.now();

        if (!urgent || diff < urgent.diff) {
          urgent = {
            prepId: prep.id,
            proc: proc,
            step: step,
            stepDate: sd,
            diff: diff
          };
        }
      }
    }

    if (!urgent) {
      questBox.innerHTML =
        '<div class="quest-box__head">' +
          '<span class="quest-box__tag quest-box__tag--done">🏆 ВСЕ ЦЕЛИ ВЫПОЛНЕНЫ</span>' +
        '</div>' +
        '<p class="quest-box__title">Отличная готовность!</p>' +
        '<p class="quest-box__meta">Все шаги во всех активных подготовках отмечены выполненными.</p>';
      return;
    }

    var dl = Utils.formatDeadline(urgent.stepDate, false);
    var color = Utils.getProcedureColor(urgent.proc);
    var isOverdue = dl.status === 'overdue';

    questBox.innerHTML =
      '<div class="quest-box__head">' +
        '<span class="quest-box__tag ' + (isOverdue ? 'quest-box__tag--overdue' : '') + '">' +
          (isOverdue ? '⚠️ СРОЧНЫЙ ШАГ' : '🎯 БЛИЖАЙШАЯ ЦЕЛЬ') +
        '</span>' +
        '<span class="quest-box__count">осталось: ' + totalPending + '</span>' +
      '</div>' +
      '<div class="quest-box__proc">' +
        '<span class="hcal-legend__dot" style="background:' + color.dot + '"></span>' +
        '<span>' + escHtml(urgent.proc.name) + '</span>' +
      '</div>' +
      '<p class="quest-box__title">' + escHtml(urgent.step.name) + '</p>' +
      '<p class="quest-box__deadline quest-box__deadline--' + dl.status + '">' + dl.text + '</p>' +
      '<button type="button" class="quest-box__link" id="quest-goto-btn">Открыть чек-лист →</button>';

    var gBtn = document.getElementById('quest-goto-btn');
    if (gBtn) {
      gBtn.addEventListener('click', function () {
        navigate('detail', urgent.prepId);
      });
    }
  }

  // ═══════════ Навигация ═══════════
  function navigate(screen, prepId, skipTipRoll) {
    var prevScreen = currentScreen;
    currentScreen = screen;
    selectedCalDay = null;

    screenHome.style.display      = screen === 'home'      ? '' : 'none';
    screenCreate.style.display    = screen === 'create'    ? '' : 'none';
    screenDetail.style.display    = screen === 'detail'    ? '' : 'none';
    screenModerator.style.display = screen === 'moderator' ? '' : 'none';

    btnHome.classList.toggle('header__btn--active', screen === 'home');
    btnCreate.classList.toggle('header__btn--active', screen === 'create');
    btnModerator.classList.toggle('header__btn--active', screen === 'moderator');
    btnBack.style.display = screen === 'detail' ? '' : 'none';

    var activeEl = screen === 'home' ? screenHome
      : screen === 'create' ? screenCreate
      : screen === 'detail' ? screenDetail
      : screenModerator;

    activeEl.style.animation = 'none';
    void activeEl.offsetHeight;
    activeEl.style.animation = '';

    // При переходе на новую «локацию» показываем свежий совет, как в играх
    if (!skipTipRoll && prevScreen !== screen) {
      rollRandomTip();
    }

    if (screen === 'home') {
      currentPrepId = null;
      var now = new Date();
      homeCalYear = now.getFullYear();
      homeCalMonth = now.getMonth();
      homeSelectedDay = null;
      renderHome();
    } else if (screen === 'create') {
      currentPrepId = null;
      populateProcedureSelect(false);
      resetForm();
    } else if (screen === 'detail' && prepId) {
      currentPrepId = prepId;
      calendarYear = null;
      calendarMonth = null;
      renderDetail(prepId);
    } else if (screen === 'moderator') {
      currentPrepId = null;
      renderModerator();
    }

    renderQuestBox();
    window.scrollTo(0, 0);
  }

  // ═══════════ Изменение пола ═══════════
  function onGenderChange() {
    Storage.setGender(genderSel.value);
    if (currentScreen === 'home') renderHome();
    if (currentScreen === 'create') onFormChange();
    if (currentScreen === 'detail' && currentPrepId) renderDetail(currentPrepId);
    if (currentScreen === 'moderator') renderModerator();
    renderQuestBox();
  }

  // ═══════════ Экран 1: Главная ═══════════
  function renderHome() {
    var preps = Storage.getPreps();
    var gender = Storage.getGender();

    if (preps.length === 0) {
      var visibleCount = Utils.getVisibleProcedures().length;
      homeContent.innerHTML =
        '<div class="empty-state">' +
          '<div class="empty-state__icon">📋</div>' +
          '<h2 class="empty-state__title">Пока ничего нет. Создайте первую подготовку</h2>' +
          '<p class="empty-state__text">В справочнике доступно ' + visibleCount + ' ' +
            Utils.pluralize(visibleCount, 'медицинская процедура', 'медицинские процедуры', 'медицинских процедур') +
            ' с персональным расчётом дедлайнов.</p>' +
          '<button class="btn btn--primary" id="empty-create">＋ Создать подготовку</button>' +
        '</div>';
      document.getElementById('empty-create').addEventListener('click', function () {
        navigate('create');
      });
      return;
    }

    var html = '<h1 class="page-title">Мои подготовки</h1>';
    html += renderMainCalendar(preps, gender);
    html += '<h2 class="section-title">Все подготовки</h2><div class="prep-grid">';

    var renderedCards = 0;
    for (var i = 0; i < preps.length; i++) {
      var prep = preps[i];
      var proc = Utils.findProcedure(prep.procedureId);
      if (!proc) continue;
      renderedCards++;

      var color = Utils.getProcedureColor(proc);
      var filtered = Utils.filterStepsByGender(proc.steps, gender);
      var doneCount = 0;
      for (var j = 0; j < filtered.length; j++) {
        var origIdx = proc.steps.indexOf(filtered[j]);
        if (prep.completed && prep.completed[origIdx]) doneCount++;
      }
      var total = filtered.length;
      var pct = total > 0 ? Math.round((doneCount / total) * 100) : 100;
      var status = Utils.calcPrepStatus(proc.steps, prep.dateTime, prep.completed || {}, gender);
      var fillClass = pct === 100 ? 'progress-bar__fill progress-bar__fill--done' : 'progress-bar__fill';

      html +=
        '<div class="prep-card" data-id="' + escAttr(prep.id) + '">' +
          '<div class="prep-card__status prep-card__status--' + status + '" title="' +
            (status === 'green' ? 'Всё в порядке' : status === 'yellow' ? 'Скоро дедлайн ближайшего шага' : 'Есть просроченные шаги') +
          '"></div>' +
          '<div class="prep-card__info">' +
            '<div class="prep-card__title-row">' +
              '<span class="prep-card__name">' + escHtml(proc.name) + '</span>' +
              (proc.category ? '<span class="proc-pill" style="background:' + color.bg + ';color:' + color.text + '">' + escHtml(proc.category) + '</span>' : '') +
            '</div>' +
            '<div class="prep-card__date">' + Utils.formatDateRu(prep.dateTime) + '</div>' +
          '</div>' +
          '<div class="prep-card__progress">' +
            '<span class="prep-card__progress-text">' + doneCount + ' из ' + total + '</span>' +
            '<div class="progress-bar"><div class="' + fillClass + '" style="width:' + pct + '%"></div></div>' +
          '</div>' +
          '<div class="prep-card__action">' +
            '<button class="btn btn--outline btn--small" data-open="' + escAttr(prep.id) + '">Открыть</button>' +
          '</div>' +
        '</div>';
    }

    if (renderedCards === 0) {
      html += '<p class="text-muted">Связанные процедуры были удалены из справочника.</p>';
    }

    html += '</div>';
    homeContent.innerHTML = html;

    var openBtns = homeContent.querySelectorAll('[data-open]');
    for (var k = 0; k < openBtns.length; k++) {
      openBtns[k].addEventListener('click', (function (id) {
        return function () { navigate('detail', id); };
      })(openBtns[k].getAttribute('data-open')));
    }

    var hcPrev = homeContent.querySelector('[data-hcal="prev"]');
    var hcNext = homeContent.querySelector('[data-hcal="next"]');
    if (hcPrev) hcPrev.addEventListener('click', function () {
      homeCalMonth--;
      if (homeCalMonth < 0) { homeCalMonth = 11; homeCalYear--; }
      homeSelectedDay = null;
      renderHome();
    });
    if (hcNext) hcNext.addEventListener('click', function () {
      homeCalMonth++;
      if (homeCalMonth > 11) { homeCalMonth = 0; homeCalYear++; }
      homeSelectedDay = null;
      renderHome();
    });

    var hcDays = homeContent.querySelectorAll('.hcal-day--clickable');
    for (var hd = 0; hd < hcDays.length; hd++) {
      hcDays[hd].addEventListener('click', function () {
        var dayStr = this.getAttribute('data-hday');
        homeSelectedDay = homeSelectedDay === dayStr ? null : dayStr;
        renderHome();
      });
    }

    var tooltipLinks = homeContent.querySelectorAll('[data-goto-prep]');
    for (var tl = 0; tl < tooltipLinks.length; tl++) {
      tooltipLinks[tl].addEventListener('click', (function (id) {
        return function () { navigate('detail', id); };
      })(tooltipLinks[tl].getAttribute('data-goto-prep')));
    }
  }

  // ═══════════ Главный календарь ═══════════
  function renderMainCalendar(preps, gender) {
    var year = homeCalYear;
    var month = homeCalMonth;

    var allStepsByDay = {};
    var procDays = {};

    for (var p = 0; p < preps.length; p++) {
      var prep = preps[p];
      var proc = Utils.findProcedure(prep.procedureId);
      if (!proc) continue;

      var color = Utils.getProcedureColor(proc);
      var procDateObj = new Date(prep.dateTime);
      var procDayKey = dateKey(procDateObj);
      procDays[procDayKey] = true;

      if (!allStepsByDay[procDayKey]) allStepsByDay[procDayKey] = [];
      allStepsByDay[procDayKey].push({
        name: '📌 День процедуры (' + String(procDateObj.getHours()).padStart(2, '0') + ':' + String(procDateObj.getMinutes()).padStart(2, '0') + ')',
        done: false,
        isProcedure: true,
        procName: proc.name,
        procColor: color,
        prepId: prep.id,
        date: procDateObj
      });

      var filtered = Utils.filterStepsByGender(proc.steps, gender);
      for (var s = 0; s < filtered.length; s++) {
        var step = filtered[s];
        var origIdx = proc.steps.indexOf(step);
        var sd = Utils.calcStepDate(prep.dateTime, step.offsetHours);
        var key = dateKey(sd);
        if (!allStepsByDay[key]) allStepsByDay[key] = [];
        allStepsByDay[key].push({
          name: step.name,
          done: !!(prep.completed && prep.completed[origIdx]),
          isProcedure: false,
          procName: proc.name,
          procColor: color,
          prepId: prep.id,
          date: sd
        });
      }
    }

    var firstDay = new Date(year, month, 1);
    var startDow = (firstDay.getDay() + 6) % 7;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var todayKey = dateKey(new Date());

    var html = '<div class="home-calendar">';
    html += '<div class="calendar-nav">';
    html += '<button class="calendar-nav__btn" data-hcal="prev">‹</button>';
    html += '<span class="calendar-nav__title">' + Utils.formatMonthYear(year, month) + '</span>';
    html += '<button class="calendar-nav__btn" data-hcal="next">›</button>';
    html += '</div>';

    var seenProcs = {};
    html += '<div class="hcal-legend">';
    for (var lp = 0; lp < preps.length; lp++) {
      var lproc = Utils.findProcedure(preps[lp].procedureId);
      if (!lproc || seenProcs[preps[lp].procedureId]) continue;
      seenProcs[preps[lp].procedureId] = true;
      var lcolor = Utils.getProcedureColor(lproc);
      html += '<span class="hcal-legend__item">' +
        '<span class="hcal-legend__dot" style="background:' + lcolor.dot + '"></span>' +
        escHtml(lproc.name) +
      '</span>';
    }
    html += '</div>';

    html += '<div class="calendar-grid">';
    var dayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    for (var d = 0; d < 7; d++) {
      html += '<div class="calendar-grid__head">' + dayNames[d] + '</div>';
    }

    for (var e = 0; e < startDow; e++) {
      html += '<div class="calendar-grid__day calendar-grid__day--other"></div>';
    }

    for (var day = 1; day <= daysInMonth; day++) {
      var curDate = new Date(year, month, day);
      var key = dateKey(curDate);
      var classes = 'calendar-grid__day';
      var isClickable = false;
      var dotsHtml = '';

      if (key === todayKey) classes += ' calendar-grid__day--today';

      if (allStepsByDay[key]) {
        isClickable = true;
        classes += ' hcal-day--clickable';

        if (procDays[key]) {
          classes += ' calendar-grid__day--procedure';
        } else {
          var allDayDone = true;
          for (var ci = 0; ci < allStepsByDay[key].length; ci++) {
            if (!allStepsByDay[key][ci].done && !allStepsByDay[key][ci].isProcedure) {
              allDayDone = false;
              break;
            }
          }
          classes += allDayDone ? ' calendar-grid__day--done' : ' calendar-grid__day--pending';
        }

        var dayProcs = {};
        for (var di = 0; di < allStepsByDay[key].length; di++) {
          var item = allStepsByDay[key][di];
          if (!dayProcs[item.prepId]) dayProcs[item.prepId] = item.procColor;
        }
        var procIds = Object.keys(dayProcs);
        if (procIds.length > 0) {
          dotsHtml = '<span class="hcal-dots">';
          for (var pi = 0; pi < Math.min(procIds.length, 4); pi++) {
            dotsHtml += '<span class="hcal-dots__dot" style="background:' + dayProcs[procIds[pi]].dot + '"></span>';
          }
          dotsHtml += '</span>';
        }
      }

      html += '<div class="' + classes + '"' +
        (isClickable ? ' data-hday="' + key + '"' : '') +
        '>' + day + dotsHtml + '</div>';
    }

    html += '</div>';

    if (homeSelectedDay && allStepsByDay[homeSelectedDay]) {
      var items = allStepsByDay[homeSelectedDay];
      var parts = homeSelectedDay.split('-');
      var tooltipTitle = parseInt(parts[2], 10) + ' ' + Utils.MONTHS_GEN[parseInt(parts[1], 10) - 1];

      var groups = {};
      var groupOrder = [];
      for (var gi = 0; gi < items.length; gi++) {
        var gItem = items[gi];
        if (!groups[gItem.prepId]) {
          groups[gItem.prepId] = { procName: gItem.procName, color: gItem.procColor, prepId: gItem.prepId, entries: [] };
          groupOrder.push(gItem.prepId);
        }
        groups[gItem.prepId].entries.push(gItem);
      }

      html += '<div class="calendar-tooltip hcal-tooltip">';
      html += '<div class="calendar-tooltip__title">Задачи на ' + tooltipTitle + '</div>';

      for (var go = 0; go < groupOrder.length; go++) {
        var grp = groups[groupOrder[go]];
        html += '<div class="hcal-tooltip__group">';
        html += '<div class="hcal-tooltip__proc" data-goto-prep="' + escAttr(grp.prepId) + '">' +
          '<span class="hcal-legend__dot" style="background:' + grp.color.dot + '"></span>' +
          '<strong>' + escHtml(grp.procName) + '</strong>' +
          '<span class="hcal-tooltip__arrow">Открыть →</span>' +
        '</div>';
        html += '<ul class="calendar-tooltip__list">';
        for (var ge = 0; ge < grp.entries.length; ge++) {
          var entry = grp.entries[ge];
          var dotColor = entry.isProcedure ? grp.color.dot : (entry.done ? 'var(--green)' : 'var(--yellow)');
          html += '<li class="calendar-tooltip__item">' +
            '<span class="calendar-tooltip__dot" style="background:' + dotColor + '"></span>' +
            escHtml(entry.name) +
            (entry.done ? ' ✓' : '') +
          '</li>';
        }
        html += '</ul></div>';
      }

      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  // ═══════════ Экран 2: Создать подготовку ═══════════
  function resetForm() {
    procSelect.value = '';
    procMeta.style.display = 'none';
    procMeta.innerHTML = '';
    procDesc.textContent = '';
    procDate.value = '';
    procTime.value = '09:00';
    previewCard.style.display = 'none';
    previewList.innerHTML = '';
    btnSubmit.disabled = true;
  }

  function onFormChange() {
    var procId = procSelect.value;
    var proc = Utils.findProcedure(procId);
    var gender = Storage.getGender();

    if (proc) {
      var color = Utils.getProcedureColor(proc);
      var filteredForMeta = Utils.filterStepsByGender(proc.steps, gender);
      procMeta.style.display = 'flex';
      procMeta.innerHTML =
        '<span class="proc-pill" style="background:' + color.bg + ';color:' + color.text + '">' +
          escHtml(proc.category || 'Процедура') +
        '</span>' +
        '<span class="proc-meta__steps">Актуальных шагов: <strong>' + filteredForMeta.length + '</strong></span>';
      procDesc.textContent = proc.description;
    } else {
      procMeta.style.display = 'none';
      procMeta.innerHTML = '';
      procDesc.textContent = '';
    }

    if (proc && procDate.value && procTime.value) {
      var dateTime = procDate.value + 'T' + procTime.value;
      var filtered = Utils.filterStepsByGender(proc.steps, gender).slice().sort(function (a, b) {
        return a.offsetHours - b.offsetHours;
      });

      var html = '';
      for (var i = 0; i < filtered.length; i++) {
        var step = filtered[i];
        var stepDate = Utils.calcStepDate(dateTime, step.offsetHours);
        var genderTag = '';
        if (step.gender !== 'all') {
          genderTag = '<span class="preview-list__gender-tag">' +
            (step.gender === 'male' ? '♂' : '♀') + '</span>';
        }
        html +=
          '<li>' +
            '<span class="preview-list__name">' + escHtml(step.name) + '</span>' +
            genderTag +
            '<span class="preview-list__date">' + Utils.formatDateShort(stepDate) + '</span>' +
          '</li>';
      }

      previewList.innerHTML = html;
      previewCard.style.display = '';
      btnSubmit.disabled = false;
    } else {
      previewCard.style.display = 'none';
      previewList.innerHTML = '';
      btnSubmit.disabled = true;
    }
  }

  function onSubmit() {
    var procId = procSelect.value;
    var proc = Utils.findProcedure(procId);
    if (!proc || !procDate.value || !procTime.value) return;

    var dateTime = procDate.value + 'T' + procTime.value;
    var id = Utils.generateId();

    var prep = {
      id: id,
      procedureId: procId,
      dateTime: dateTime,
      completed: {},
      createdAt: new Date().toISOString()
    };

    Storage.addPrep(prep);
    showToast('Подготовка «' + proc.name + '» создана');
    navigate('detail', id);
  }

  // ═══════════ Экран 3: Карточка подготовки ═══════════
  function renderDetail(prepId) {
    var prep = Storage.getPrep(prepId);
    if (!prep) { navigate('home'); return; }

    var proc = Utils.findProcedure(prep.procedureId);
    if (!proc) { navigate('home'); return; }

    var color = Utils.getProcedureColor(proc);
    var gender = Storage.getGender();
    var filtered = Utils.filterStepsByGender(proc.steps, gender);
    var doneCount = 0;
    for (var i = 0; i < filtered.length; i++) {
      var origIdx = proc.steps.indexOf(filtered[i]);
      if (prep.completed && prep.completed[origIdx]) doneCount++;
    }
    var total = filtered.length;
    var pct = total > 0 ? Math.round((doneCount / total) * 100) : 100;
    var fillClass = pct === 100 ? 'progress-bar__fill progress-bar__fill--done' : 'progress-bar__fill';

    var nextAction = null;
    var nextActionOverdue = false;
    var allDone = doneCount === total;

    if (!allDone) {
      var nearestDiff = Infinity;
      for (var j = 0; j < filtered.length; j++) {
        var oIdx = proc.steps.indexOf(filtered[j]);
        if (prep.completed && prep.completed[oIdx]) continue;
        var sd = Utils.calcStepDate(prep.dateTime, filtered[j].offsetHours);
        var diff = sd.getTime() - Date.now();
        if (diff < 0) {
          if (nearestDiff >= 0 || diff < nearestDiff) {
            nearestDiff = diff;
            nextAction = filtered[j];
          }
        } else if (nearestDiff >= 0 && diff < nearestDiff) {
          nearestDiff = diff;
          nextAction = filtered[j];
        }
      }
      if (nextAction) {
        var nad = Utils.calcStepDate(prep.dateTime, nextAction.offsetHours);
        nextActionOverdue = nad.getTime() < Date.now();
      }
    }

    var procDateObj = new Date(prep.dateTime);
    if (calendarYear === null || calendarMonth === null) {
      calendarYear = procDateObj.getFullYear();
      calendarMonth = procDateObj.getMonth();
    }

    var html = '';
    html +=
      '<div class="detail-header">' +
        '<div class="detail-header__top">' +
          '<h1 class="detail-header__title">' + escHtml(proc.name) + '</h1>' +
          (proc.category ? '<span class="proc-pill" style="background:' + color.bg + ';color:' + color.text + '">' + escHtml(proc.category) + '</span>' : '') +
        '</div>' +
        '<p class="detail-header__date">Дата процедуры: ' + Utils.formatDateRu(prep.dateTime) + '</p>' +
      '</div>';

    html +=
      '<div class="detail-progress">' +
        '<div class="progress-bar"><div class="' + fillClass + '" style="width:' + pct + '%"></div></div>' +
        '<p class="detail-progress__label">Сделано ' + doneCount + ' из ' + total + ' шагов</p>' +
      '</div>';

    if (allDone) {
      html +=
        '<div class="next-action next-action--done">' +
          '<span class="next-action__icon">✅</span>' +
          '<span>Всё готово! Все шаги подготовки выполнены.</span>' +
        '</div>';
    } else if (nextAction) {
      var naDate = Utils.calcStepDate(prep.dateTime, nextAction.offsetHours);
      var dl = Utils.formatDeadline(naDate, false);
      var bannerClass = nextActionOverdue ? 'next-action--overdue' : 'next-action--warning';
      var bannerIcon = nextActionOverdue ? '🔴' : '⏰';
      var bannerPrefix = nextActionOverdue ? 'Просрочено: ' : 'Следующее действие: ';
      html +=
        '<div class="next-action ' + bannerClass + '">' +
          '<span class="next-action__icon">' + bannerIcon + '</span>' +
          '<span>' + bannerPrefix + escHtml(nextAction.name) + ' — <strong>' + dl.text + '</strong></span>' +
        '</div>';
    }

    html += renderCalendar(prep, proc, filtered);

    html += '<h2 class="checklist-title">Чек-лист подготовки</h2>';
    html += '<ul class="checklist">';

    var sortedFiltered = filtered.slice().sort(function (a, b) {
      return a.offsetHours - b.offsetHours;
    });

    for (var s = 0; s < sortedFiltered.length; s++) {
      var step = sortedFiltered[s];
      var origIndex = proc.steps.indexOf(step);
      var isDone = !!(prep.completed && prep.completed[origIndex]);
      var stepDate = Utils.calcStepDate(prep.dateTime, step.offsetHours);
      var deadline = Utils.formatDeadline(stepDate, isDone);
      var itemClass = 'checklist__item';
      if (deadline.status === 'done') itemClass += ' checklist__item--done';
      else if (deadline.status === 'overdue') itemClass += ' checklist__item--overdue';
      else if (deadline.status === 'soon') itemClass += ' checklist__item--soon';

      var genderMark = '';
      if (step.gender !== 'all') {
        genderMark = ' <span class="preview-list__gender-tag">' + (step.gender === 'male' ? '♂' : '♀') + '</span>';
      }

      html +=
        '<li class="' + itemClass + '">' +
          '<label class="checklist__checkbox">' +
            '<input type="checkbox" data-step="' + origIndex + '"' + (isDone ? ' checked' : '') + '>' +
            '<span class="checklist__checkmark"></span>' +
          '</label>' +
          '<div class="checklist__body">' +
            '<div class="checklist__name">' + escHtml(step.name) + genderMark + '</div>' +
            '<div class="checklist__deadline">' +
              deadline.text + ' · <span class="checklist__abs-time">' + Utils.formatDateShort(stepDate) + '</span>' +
            '</div>' +
          '</div>' +
        '</li>';
    }

    html += '</ul>';

    html +=
      '<div class="delete-section">' +
        '<button class="btn btn--danger btn--small" id="btn-delete-prep">Удалить подготовку</button>' +
      '</div>';

    detailContent.innerHTML = html;

    var checkboxes = detailContent.querySelectorAll('.checklist__checkbox input');
    for (var c = 0; c < checkboxes.length; c++) {
      checkboxes[c].addEventListener('change', (function (prepIdRef) {
        return function (e) {
          var stepIdx = parseInt(e.target.getAttribute('data-step'), 10);
          var p = Storage.getPrep(prepIdRef);
          if (!p) return;
          if (!p.completed) p.completed = {};
          p.completed[stepIdx] = e.target.checked;
          Storage.updatePrep(prepIdRef, { completed: p.completed });
          renderDetail(prepIdRef);
          renderQuestBox();
        };
      })(prepId));
    }

    var calPrev = detailContent.querySelector('[data-cal="prev"]');
    var calNext = detailContent.querySelector('[data-cal="next"]');
    if (calPrev) calPrev.addEventListener('click', function () {
      calendarMonth--;
      if (calendarMonth < 0) { calendarMonth = 11; calendarYear--; }
      selectedCalDay = null;
      renderDetail(prepId);
    });
    if (calNext) calNext.addEventListener('click', function () {
      calendarMonth++;
      if (calendarMonth > 11) { calendarMonth = 0; calendarYear++; }
      selectedCalDay = null;
      renderDetail(prepId);
    });

    var calDays = detailContent.querySelectorAll('.calendar-grid__day--clickable');
    for (var d = 0; d < calDays.length; d++) {
      calDays[d].addEventListener('click', function () {
        var dayStr = this.getAttribute('data-day');
        selectedCalDay = selectedCalDay === dayStr ? null : dayStr;
        renderDetail(prepId);
      });
    }

    var delBtn = document.getElementById('btn-delete-prep');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        openConfirmModal({
          icon: '⚠️',
          title: 'Удалить подготовку?',
          text: 'Это действие нельзя отменить. Все ваши отметки по этой процедуре будут удалены.',
          confirmText: 'Удалить',
          onConfirm: function () {
            Storage.deletePrep(prepId);
            showToast('Подготовка удалена');
            navigate('home');
          }
        });
      });
    }
  }

  // ═══════════ Мини-календарь карточки ═══════════
  function renderCalendar(prep, proc, filteredSteps) {
    var year = calendarYear;
    var month = calendarMonth;
    var procDate = new Date(prep.dateTime);

    var stepsByDay = {};
    for (var i = 0; i < filteredSteps.length; i++) {
      var step = filteredSteps[i];
      var sd = Utils.calcStepDate(prep.dateTime, step.offsetHours);
      var key = dateKey(sd);
      if (!stepsByDay[key]) stepsByDay[key] = [];
      var origIdx = proc.steps.indexOf(step);
      stepsByDay[key].push({
        step: step,
        origIdx: origIdx,
        date: sd,
        done: !!(prep.completed && prep.completed[origIdx])
      });
    }

    var firstDay = new Date(year, month, 1);
    var startDow = (firstDay.getDay() + 6) % 7;
    var daysInMonth = new Date(year, month + 1, 0).getDate();

    var html = '<div class="calendar-wrap">';
    html += '<div class="calendar-nav">';
    html += '<button class="calendar-nav__btn" data-cal="prev">‹</button>';
    html += '<span class="calendar-nav__title">' + Utils.formatMonthYear(year, month) + '</span>';
    html += '<button class="calendar-nav__btn" data-cal="next">›</button>';
    html += '</div>';

    html += '<div class="calendar-grid">';
    var dayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    for (var d = 0; d < 7; d++) {
      html += '<div class="calendar-grid__head">' + dayNames[d] + '</div>';
    }

    for (var e = 0; e < startDow; e++) {
      html += '<div class="calendar-grid__day calendar-grid__day--other"></div>';
    }

    var todayKey = dateKey(new Date());
    var procKey = dateKey(procDate);

    for (var day = 1; day <= daysInMonth; day++) {
      var curDate = new Date(year, month, day);
      var key = dateKey(curDate);
      var classes = 'calendar-grid__day';
      var isClickable = false;

      if (key === todayKey) classes += ' calendar-grid__day--today';
      if (key === procKey)  classes += ' calendar-grid__day--procedure';

      if (stepsByDay[key] && key !== procKey) {
        var allDone = true;
        for (var si = 0; si < stepsByDay[key].length; si++) {
          if (!stepsByDay[key][si].done) { allDone = false; break; }
        }
        classes += allDone ? ' calendar-grid__day--done' : ' calendar-grid__day--pending';
      }

      if (stepsByDay[key]) {
        classes += ' calendar-grid__day--clickable';
        isClickable = true;
      }

      html += '<div class="' + classes + '"' +
        (isClickable ? ' data-day="' + key + '"' : '') +
        '>' + day + '</div>';
    }

    html += '</div>';

    if (selectedCalDay && stepsByDay[selectedCalDay]) {
      var items = stepsByDay[selectedCalDay];
      var parts = selectedCalDay.split('-');
      var tooltipTitle = parseInt(parts[2], 10) + ' ' + Utils.MONTHS_GEN[parseInt(parts[1], 10) - 1];

      html += '<div class="calendar-tooltip">';
      html += '<div class="calendar-tooltip__title">Шаги на ' + tooltipTitle + '</div>';
      html += '<ul class="calendar-tooltip__list">';
      for (var t = 0; t < items.length; t++) {
        var dotColor = items[t].done ? 'var(--green)' : 'var(--yellow)';
        html += '<li class="calendar-tooltip__item">' +
          '<span class="calendar-tooltip__dot" style="background:' + dotColor + '"></span>' +
          escHtml(items[t].step.name) +
          (items[t].done ? ' ✓' : '') +
        '</li>';
      }
      html += '</ul></div>';
    }

    html += '</div>';
    return html;
  }

  // ═══════════════════════════════════════════════════════════════
  // ЭКРАН 4: КАБИНЕТ МОДЕРАТОРА
  // ═══════════════════════════════════════════════════════════════
  function renderModerator() {
    if (!Storage.isModAuthed()) {
      renderModeratorLogin();
      return;
    }

    var procs = Storage.getProcedures();
    var tips = Storage.getTips();
    var preps = Storage.getPreps();

    var visibleProcs = 0;
    var totalSteps = 0;
    for (var i = 0; i < procs.length; i++) {
      if (!procs[i].hidden) visibleProcs++;
      totalSteps += (procs[i].steps ? procs[i].steps.length : 0);
    }
    var activeTipsCount = tips.filter(function (t) { return t.active !== false; }).length;

    var html = '';
    html +=
      '<div class="mod-header">' +
        '<div>' +
          '<span class="mod-badge">🛡️ Панель управления</span>' +
          '<h1 class="page-title mod-header__title">Кабинет модератора</h1>' +
        '</div>' +
        '<button type="button" class="btn btn--secondary btn--small" id="mod-logout-btn">Выйти из кабинета</button>' +
      '</div>';

    // Сводка статистики
    html +=
      '<div class="mod-stats">' +
        '<div class="mod-stat">' +
          '<span class="mod-stat__val">' + procs.length + '</span>' +
          '<span class="mod-stat__label">Процедур (' + visibleProcs + ' актив.)</span>' +
        '</div>' +
        '<div class="mod-stat">' +
          '<span class="mod-stat__val">' + totalSteps + '</span>' +
          '<span class="mod-stat__label">Шагов подготовки</span>' +
        '</div>' +
        '<div class="mod-stat">' +
          '<span class="mod-stat__val">' + activeTipsCount + ' / ' + tips.length + '</span>' +
          '<span class="mod-stat__label">Советов в ротации</span>' +
        '</div>' +
        '<div class="mod-stat">' +
          '<span class="mod-stat__val">' + preps.length + '</span>' +
          '<span class="mod-stat__label">Подготовок создано</span>' +
        '</div>' +
      '</div>';

    // Вкладки кабинета
    html +=
      '<div class="mod-tabs">' +
        '<button type="button" class="mod-tab ' + (modTab === 'procedures' ? 'mod-tab--active' : '') + '" data-mod-tab="procedures">' +
          '📋 Справочник процедур (' + procs.length + ')' +
        '</button>' +
        '<button type="button" class="mod-tab ' + (modTab === 'tips' ? 'mod-tab--active' : '') + '" data-mod-tab="tips">' +
          '💡 Советы при загрузке (' + tips.length + ')' +
        '</button>' +
      '</div>';

    if (modTab === 'procedures') {
      html += renderModeratorProceduresTab(procs);
    } else {
      html += renderModeratorTipsTab(tips);
    }

    moderatorContent.innerHTML = html;
    bindModeratorEvents();
  }

  function renderModeratorLogin() {
    moderatorContent.innerHTML =
      '<div class="mod-login">' +
        '<div class="mod-login__icon">🛡️</div>' +
        '<h1 class="mod-login__title">Кабинет модератора</h1>' +
        '<p class="mod-login__desc">Отдельный раздел для управления медицинскими процедурами, шагами подготовки по полу и временем, а также базой советов.</p>' +
        '<form id="mod-login-form" class="mod-login__form">' +
          '<input type="password" id="mod-pin-input" class="form-input" placeholder="Код доступа модератора (демо: admin)" autocomplete="off">' +
          '<p class="mod-login__error" id="mod-login-error" style="display:none;">Неверный код доступа. Попробуйте «admin» или демо-вход.</p>' +
          '<div class="mod-login__actions">' +
            '<button type="submit" class="btn btn--primary">Войти</button>' +
            '<button type="button" class="btn btn--secondary" id="mod-demo-btn">⚡ Демо-вход в 1 клик</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    var form = document.getElementById('mod-login-form');
    var pinInput = document.getElementById('mod-pin-input');
    var errEl = document.getElementById('mod-login-error');
    var demoBtn = document.getElementById('mod-demo-btn');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var code = (pinInput.value || '').trim().toLowerCase();
      if (code === 'admin' || code === '1234' || code === 'moderator' || code === 'mod') {
        Storage.setModAuthed(true);
        showToast('Вход в кабинет модератора выполнен');
        renderModerator();
      } else {
        errEl.style.display = '';
        pinInput.focus();
      }
    });

    demoBtn.addEventListener('click', function () {
      Storage.setModAuthed(true);
      showToast('Демо-режим модератора активирован');
      renderModerator();
    });
  }

  // ── Вкладка процедур ──
  function renderModeratorProceduresTab(procs) {
    var html = '';

    // Редактор процедуры (если открыт)
    if (editingProc) {
      html += renderProcedureEditor(editingProc);
    }

    // Панель инструментов
    html +=
      '<div class="mod-toolbar">' +
        '<input type="text" id="mod-search-input" class="form-input mod-toolbar__search" placeholder="Поиск по названию или категории…" value="' + escAttr(modSearch) + '">' +
        '<div class="mod-filters">' +
          '<button type="button" class="mod-filter-btn ' + (modFilter === 'all' ? 'mod-filter-btn--active' : '') + '" data-mfilter="all">Все</button>' +
          '<button type="button" class="mod-filter-btn ' + (modFilter === 'visible' ? 'mod-filter-btn--active' : '') + '" data-mfilter="visible">Активные</button>' +
          '<button type="button" class="mod-filter-btn ' + (modFilter === 'hidden' ? 'mod-filter-btn--active' : '') + '" data-mfilter="hidden">Скрытые</button>' +
        '</div>' +
        '<div class="mod-toolbar__actions">' +
          '<button type="button" class="btn btn--primary btn--small" id="mod-add-proc">＋ Новая процедура</button>' +
          '<button type="button" class="btn btn--secondary btn--small" id="mod-reset-procs" title="Вернуть стандартный набор процедур">↺ Сбросить базу</button>' +
        '</div>' +
      '</div>';

    // Фильтрация списка
    var q = modSearch.trim().toLowerCase();
    var filteredProcs = procs.filter(function (p) {
      if (modFilter === 'visible' && p.hidden) return false;
      if (modFilter === 'hidden' && !p.hidden) return false;
      if (q) {
        var inName = (p.name || '').toLowerCase().indexOf(q) !== -1;
        var inCat  = (p.category || '').toLowerCase().indexOf(q) !== -1;
        var inDesc = (p.description || '').toLowerCase().indexOf(q) !== -1;
        if (!inName && !inCat && !inDesc) return false;
      }
      return true;
    });

    if (filteredProcs.length === 0) {
      html += '<div class="mod-empty">По вашему фильтру процедуры не найдены.</div>';
      return html;
    }

    html += '<div class="mod-proc-list">';
    for (var i = 0; i < filteredProcs.length; i++) {
      var proc = filteredProcs[i];
      var color = Utils.getProcedureColor(proc);
      var steps = proc.steps || [];
      var maleSteps = 0;
      var femaleSteps = 0;
      for (var s = 0; s < steps.length; s++) {
        if (steps[s].gender === 'male') maleSteps++;
        if (steps[s].gender === 'female') femaleSteps++;
      }

      html +=
        '<div class="mod-proc-card ' + (proc.hidden ? 'mod-proc-card--hidden' : '') + '">' +
          '<div class="mod-proc-card__top">' +
            '<div class="mod-proc-card__title-wrap">' +
              '<span class="mod-color-dot" style="background:' + color.dot + '"></span>' +
              '<h3 class="mod-proc-card__title">' + escHtml(proc.name) + '</h3>' +
              '<span class="proc-pill" style="background:' + color.bg + ';color:' + color.text + '">' + escHtml(proc.category || 'Общее') + '</span>' +
              '<span class="mod-status-pill ' + (proc.hidden ? 'mod-status-pill--hidden' : 'mod-status-pill--live') + '">' +
                (proc.hidden ? 'Скрыта' : 'Опубликована') +
              '</span>' +
            '</div>' +
            '<div class="mod-proc-card__actions">' +
              '<button type="button" class="btn btn--secondary btn--small" data-proc-edit="' + escAttr(proc.id) + '">✏️ Изменить</button>' +
              '<button type="button" class="btn btn--secondary btn--small" data-proc-toggle="' + escAttr(proc.id) + '">' +
                (proc.hidden ? '👁️ Показать' : '🙈 Скрыть') +
              '</button>' +
              '<button type="button" class="btn btn--secondary btn--small" data-proc-dup="' + escAttr(proc.id) + '" title="Дублировать шаблон">📋 Копия</button>' +
              '<button type="button" class="btn btn--danger btn--small" data-proc-del="' + escAttr(proc.id) + '" title="Удалить процедуру">🗑️</button>' +
            '</div>' +
          '</div>' +
          '<p class="mod-proc-card__desc">' + escHtml(proc.description) + '</p>' +
          '<div class="mod-proc-card__meta">' +
            '<span>Всего шагов: <strong>' + steps.length + '</strong></span>' +
            '<span>Общих: <strong>' + (steps.length - maleSteps - femaleSteps) + '</strong></span>' +
            '<span>Мужских ♂: <strong>' + maleSteps + '</strong></span>' +
            '<span>Женских ♀: <strong>' + femaleSteps + '</strong></span>' +
          '</div>' +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  function createDraftFromProcedure(proc) {
    if (!proc) {
      return {
        isNew: true,
        id: 'proc_' + Utils.generateId(),
        name: '',
        category: 'Лаборатория',
        color: 'blue',
        hidden: false,
        description: '',
        steps: [
          { name: 'Исключить алкоголь и тяжёлую пищу', offsetVal: 24, offsetUnit: 'hours', gender: 'all' },
          { name: 'Соблюдать режим голода перед визитом', offsetVal: 8, offsetUnit: 'hours', gender: 'all' }
        ]
      };
    }

    var draftSteps = (proc.steps || []).map(function (st) {
      var absH = Math.abs(Number(st.offsetHours) || 1);
      var useDays = absH >= 24 && absH % 24 === 0;
      return {
        name: st.name || '',
        offsetVal: useDays ? (absH / 24) : absH,
        offsetUnit: useDays ? 'days' : 'hours',
        gender: st.gender || 'all'
      };
    });

    return {
      isNew: false,
      id: proc.id,
      name: proc.name || '',
      category: proc.category || 'Общее',
      color: proc.color || 'blue',
      hidden: !!proc.hidden,
      description: proc.description || '',
      steps: draftSteps
    };
  }

  function renderProcedureEditor(draft) {
    var html = '<div class="mod-editor" id="mod-proc-editor">';
    html += '<div class="mod-editor__head">';
    html += '<h2 class="mod-editor__title">' + (draft.isNew ? '➕ Создание новой процедуры' : '✏️ Редактирование: ' + escHtml(draft.name || 'Без названия')) + '</h2>';
    html += '<button type="button" class="btn btn--secondary btn--small" id="mod-editor-cancel-top">Закрыть</button>';
    html += '</div>';

    if (modFormError) {
      html += '<div class="mod-alert-error">' + escHtml(modFormError) + '</div>';
    }

    html += '<div class="mod-editor__grid">';
    html +=
      '<div class="mod-field">' +
        '<label class="mod-label">Название процедуры *</label>' +
        '<input type="text" id="ed-proc-name" class="form-input" placeholder="Например: УЗИ щитовидной железы" value="' + escAttr(draft.name) + '">' +
      '</div>' +
      '<div class="mod-field">' +
        '<label class="mod-label">Категория</label>' +
        '<input type="text" id="ed-proc-cat" list="proc-cat-list" class="form-input" placeholder="Лаборатория, УЗИ, Эндоскопия…" value="' + escAttr(draft.category) + '">' +
        '<datalist id="proc-cat-list">' +
          '<option value="Лаборатория"></option>' +
          '<option value="Томография"></option>' +
          '<option value="Эндоскопия"></option>' +
          '<option value="УЗИ-диагностика"></option>' +
          '<option value="Функциональная диагностика"></option>' +
          '<option value="Хирургия и стационар"></option>' +
        '</datalist>' +
      '</div>';
    html += '</div>';

    // Выбор цвета для главного календаря
    html += '<div class="mod-field">';
    html += '<label class="mod-label">Цвет метки в общем календаре</label>';
    html += '<div class="mod-swatches">';
    for (var c = 0; c < PROCEDURE_COLORS.length; c++) {
      var sw = PROCEDURE_COLORS[c];
      var activeSw = draft.color === sw.id ? ' mod-swatch--active' : '';
      html += '<button type="button" class="mod-swatch' + activeSw + '" data-pick-color="' + sw.id + '" title="' + escAttr(sw.label) + '" style="background:' + sw.hex + '"></button>';
    }
    html += '</div></div>';

    html +=
      '<div class="mod-field">' +
        '<label class="mod-label">Краткое описание для пациента *</label>' +
        '<textarea id="ed-proc-desc" class="form-input mod-textarea" rows="2" placeholder="1–2 понятных предложения о сути процедуры и ключевом правиле подготовки">' + escHtml(draft.description) + '</textarea>' +
      '</div>';

    html +=
      '<label class="mod-check-row">' +
        '<input type="checkbox" id="ed-proc-visible"' + (!draft.hidden ? ' checked' : '') + '>' +
        '<span>Опубликовать процедуру (доступна пользователям на экране «Создать»)</span>' +
      '</label>';

    // Шаги подготовки
    html +=
      '<div class="mod-steps-head">' +
        '<h3 class="mod-steps-head__title">Шаги подготовки (' + draft.steps.length + ')</h3>' +
        '<div class="mod-steps-head__btns">' +
          '<button type="button" class="btn btn--secondary btn--small" id="ed-sort-steps">⇅ Сортировать по времени</button>' +
          '<button type="button" class="btn btn--outline btn--small" id="ed-add-step">＋ Добавить шаг</button>' +
        '</div>' +
      '</div>';

    html += '<div class="mod-steps-list">';
    for (var i = 0; i < draft.steps.length; i++) {
      var st = draft.steps[i];
      html +=
        '<div class="mod-step-row" data-step-row="' + i + '">' +
          '<span class="mod-step-row__num">' + (i + 1) + '</span>' +
          '<input type="text" class="form-input mod-step-row__name" data-st-name="' + i + '" placeholder="Что нужно сделать пациенту…" value="' + escAttr(st.name) + '">' +
          '<div class="mod-step-row__time">' +
            '<span class="mod-step-row__prefix">за</span>' +
            '<input type="number" min="1" max="720" class="form-input mod-step-row__val" data-st-val="' + i + '" value="' + escAttr(String(st.offsetVal)) + '">' +
            '<select class="form-select mod-step-row__unit" data-st-unit="' + i + '">' +
              '<option value="hours"' + (st.offsetUnit === 'hours' ? ' selected' : '') + '>ч.</option>' +
              '<option value="days"' + (st.offsetUnit === 'days' ? ' selected' : '') + '>дн.</option>' +
            '</select>' +
          '</div>' +
          '<select class="form-select mod-step-row__gender" data-st-gender="' + i + '">' +
            '<option value="all"' + (st.gender === 'all' ? ' selected' : '') + '>Всем</option>' +
            '<option value="male"' + (st.gender === 'male' ? ' selected' : '') + '>Муж. ♂</option>' +
            '<option value="female"' + (st.gender === 'female' ? ' selected' : '') + '>Жен. ♀</option>' +
          '</select>' +
          '<button type="button" class="mod-step-row__del" data-st-del="' + i + '" title="Удалить шаг">✕</button>' +
        '</div>';
    }
    html += '</div>';

    html +=
      '<div class="mod-editor__footer">' +
        '<button type="button" class="btn btn--secondary" id="mod-editor-cancel">Отмена</button>' +
        '<button type="button" class="btn btn--primary" id="mod-editor-save">💾 Сохранить процедуру</button>' +
      '</div>';

    html += '</div>';
    return html;
  }

  // Читает актуальные значения полей редактора процедуры в editingProc перед перерисовкой
  function syncDraftFromDOM() {
    if (!editingProc) return;
    var nameEl = document.getElementById('ed-proc-name');
    var catEl  = document.getElementById('ed-proc-cat');
    var descEl = document.getElementById('ed-proc-desc');
    var visEl  = document.getElementById('ed-proc-visible');

    if (nameEl) editingProc.name = nameEl.value;
    if (catEl)  editingProc.category = catEl.value;
    if (descEl) editingProc.description = descEl.value;
    if (visEl)  editingProc.hidden = !visEl.checked;

    for (var i = 0; i < editingProc.steps.length; i++) {
      var nInput = moderatorContent.querySelector('[data-st-name="' + i + '"]');
      var vInput = moderatorContent.querySelector('[data-st-val="' + i + '"]');
      var uInput = moderatorContent.querySelector('[data-st-unit="' + i + '"]');
      var gInput = moderatorContent.querySelector('[data-st-gender="' + i + '"]');
      if (nInput) editingProc.steps[i].name = nInput.value;
      if (vInput) editingProc.steps[i].offsetVal = Math.max(1, parseInt(vInput.value, 10) || 1);
      if (uInput) editingProc.steps[i].offsetUnit = uInput.value;
      if (gInput) editingProc.steps[i].gender = gInput.value;
    }
  }

  // ── Вкладка советов ──
  function renderModeratorTipsTab(tips) {
    var html = '';

    if (editingTip) {
      html +=
        '<div class="mod-editor">' +
          '<div class="mod-editor__head">' +
            '<h2 class="mod-editor__title">' + (editingTip.isNew ? '➕ Новый совет для левой панели' : '✏️ Редактирование совета') + '</h2>' +
            '<button type="button" class="btn btn--secondary btn--small" id="tip-ed-cancel-top">Закрыть</button>' +
          '</div>' +
          (modFormError ? '<div class="mod-alert-error">' + escHtml(modFormError) + '</div>' : '') +
          '<div class="mod-editor__grid">' +
            '<div class="mod-field">' +
              '<label class="mod-label">Заголовок совета *</label>' +
              '<input type="text" id="ed-tip-title" class="form-input" placeholder="Короткий цепляющий заголовок" value="' + escAttr(editingTip.title) + '">' +
            '</div>' +
            '<div class="mod-field">' +
              '<label class="mod-label">Рубрика / локация</label>' +
              '<input type="text" id="ed-tip-cat" class="form-input" placeholder="Анализы, МРТ, Лайфхак, Режим…" value="' + escAttr(editingTip.category) + '">' +
            '</div>' +
          '</div>' +
          '<div class="mod-field">' +
            '<label class="mod-label">Текст рекомендации *</label>' +
            '<textarea id="ed-tip-text" class="form-input mod-textarea" rows="3" placeholder="Полезный факт или совет, который увидит пользователь слева…">' + escHtml(editingTip.text) + '</textarea>' +
          '</div>' +
          '<div class="mod-editor__footer">' +
            '<button type="button" class="btn btn--secondary" id="tip-ed-cancel">Отмена</button>' +
            '<button type="button" class="btn btn--primary" id="tip-ed-save">💾 Сохранить совет</button>' +
          '</div>' +
        '</div>';
    }

    html +=
      '<div class="mod-toolbar">' +
        '<p class="mod-toolbar__hint">Эти карточки ротируются в левой колонке сайта с таймером, как подсказки на экранах загрузки в играх.</p>' +
        '<div class="mod-toolbar__actions">' +
          '<button type="button" class="btn btn--primary btn--small" id="mod-add-tip">＋ Добавить совет</button>' +
          '<button type="button" class="btn btn--secondary btn--small" id="mod-reset-tips">↺ Сбросить советы</button>' +
        '</div>' +
      '</div>';

    html += '<div class="mod-proc-list">';
    for (var i = 0; i < tips.length; i++) {
      var t = tips[i];
      var isLive = t.active !== false;
      html +=
        '<div class="mod-proc-card ' + (!isLive ? 'mod-proc-card--hidden' : '') + '">' +
          '<div class="mod-proc-card__top">' +
            '<div class="mod-proc-card__title-wrap">' +
              '<span class="tip-box__cat">' + escHtml(t.category || 'Совет') + '</span>' +
              '<h3 class="mod-proc-card__title">' + escHtml(t.title) + '</h3>' +
              '<span class="mod-status-pill ' + (isLive ? 'mod-status-pill--live' : 'mod-status-pill--hidden') + '">' +
                (isLive ? 'В ротации' : 'Скрыт') +
              '</span>' +
            '</div>' +
            '<div class="mod-proc-card__actions">' +
              '<button type="button" class="btn btn--secondary btn--small" data-tip-edit="' + escAttr(t.id) + '">✏️ Изменить</button>' +
              '<button type="button" class="btn btn--secondary btn--small" data-tip-toggle="' + escAttr(t.id) + '">' +
                (isLive ? '🙈 Скрыть' : '👁️ Включить') +
              '</button>' +
              '<button type="button" class="btn btn--danger btn--small" data-tip-del="' + escAttr(t.id) + '">🗑️</button>' +
            '</div>' +
          '</div>' +
          '<p class="mod-proc-card__desc">' + escHtml(t.text) + '</p>' +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  // ── Обработчики событий кабинета модератора ──
  function bindModeratorEvents() {
    var logoutBtn = document.getElementById('mod-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        Storage.setModAuthed(false);
        editingProc = null;
        editingTip = null;
        showToast('Вы вышли из кабинета модератора');
        renderModerator();
      });
    }

    // Переключение вкладок
    var tabBtns = moderatorContent.querySelectorAll('[data-mod-tab]');
    for (var tb = 0; tb < tabBtns.length; tb++) {
      tabBtns[tb].addEventListener('click', function () {
        modTab = this.getAttribute('data-mod-tab');
        modFormError = '';
        renderModerator();
      });
    }

    // Поиск и фильтры процедур
    var searchInput = document.getElementById('mod-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        syncDraftFromDOM();
        var pos = this.selectionStart;
        modSearch = this.value;
        renderModerator();
        var restored = document.getElementById('mod-search-input');
        if (restored) {
          restored.focus();
          try { restored.setSelectionRange(pos, pos); } catch (e) {}
        }
      });
    }

    var filterBtns = moderatorContent.querySelectorAll('[data-mfilter]');
    for (var fb = 0; fb < filterBtns.length; fb++) {
      filterBtns[fb].addEventListener('click', function () {
        syncDraftFromDOM();
        modFilter = this.getAttribute('data-mfilter');
        renderModerator();
      });
    }

    // Создание и сброс процедур
    var addProcBtn = document.getElementById('mod-add-proc');
    if (addProcBtn) {
      addProcBtn.addEventListener('click', function () {
        editingProc = createDraftFromProcedure(null);
        modFormError = '';
        renderModerator();
        window.scrollTo(0, 0);
      });
    }

    var resetProcsBtn = document.getElementById('mod-reset-procs');
    if (resetProcsBtn) {
      resetProcsBtn.addEventListener('click', function () {
        openConfirmModal({
          icon: '↺',
          title: 'Сбросить справочник процедур?',
          text: 'Все изменения модератора будут отменены, и вернутся 9 стандартных медицинских процедур.',
          confirmText: 'Сбросить',
          onConfirm: function () {
            Storage.resetProcedures();
            editingProc = null;
            populateProcedureSelect(true);
            showToast('Справочник процедур восстановлен');
            renderModerator();
            renderQuestBox();
          }
        });
      });
    }

    // Действия над карточками процедур
    var editBtns = moderatorContent.querySelectorAll('[data-proc-edit]');
    for (var eb = 0; eb < editBtns.length; eb++) {
      editBtns[eb].addEventListener('click', function () {
        var proc = Utils.findProcedure(this.getAttribute('data-proc-edit'));
        if (!proc) return;
        editingProc = createDraftFromProcedure(proc);
        modFormError = '';
        renderModerator();
        window.scrollTo(0, 0);
      });
    }

    var toggleBtns = moderatorContent.querySelectorAll('[data-proc-toggle]');
    for (var tg = 0; tg < toggleBtns.length; tg++) {
      toggleBtns[tg].addEventListener('click', function () {
        syncDraftFromDOM();
        var id = this.getAttribute('data-proc-toggle');
        Storage.toggleProcedureHidden(id);
        populateProcedureSelect(true);
        var updated = Utils.findProcedure(id);
        showToast(updated && updated.hidden ? 'Процедура скрыта из формы создания' : 'Процедура опубликована');
        renderModerator();
      });
    }

    var dupBtns = moderatorContent.querySelectorAll('[data-proc-dup]');
    for (var db = 0; db < dupBtns.length; db++) {
      dupBtns[db].addEventListener('click', function () {
        syncDraftFromDOM();
        var orig = Utils.findProcedure(this.getAttribute('data-proc-dup'));
        if (!orig) return;
        var copy = JSON.parse(JSON.stringify(orig));
        copy.id = 'proc_' + Utils.generateId();
        copy.name = orig.name + ' (копия)';
        Storage.upsertProcedure(copy);
        populateProcedureSelect(true);
        showToast('Создана копия процедуры');
        renderModerator();
      });
    }

    var delBtns = moderatorContent.querySelectorAll('[data-proc-del]');
    for (var dl = 0; dl < delBtns.length; dl++) {
      delBtns[dl].addEventListener('click', function () {
        var id = this.getAttribute('data-proc-del');
        var proc = Utils.findProcedure(id);
        if (!proc) return;
        openConfirmModal({
          icon: '🗑️',
          title: 'Удалить процедуру «' + proc.name + '»?',
          text: 'Процедура исчезнет из справочника. Если нужно просто временно убрать её из списка выбора — используйте кнопку «Скрыть».',
          confirmText: 'Удалить',
          onConfirm: function () {
            Storage.deleteProcedure(id);
            if (editingProc && editingProc.id === id) editingProc = null;
            populateProcedureSelect(true);
            showToast('Процедура удалена');
            renderModerator();
            renderQuestBox();
          }
        });
      });
    }

    // События внутри конструктора процедуры
    if (editingProc) {
      var colorSwatches = moderatorContent.querySelectorAll('[data-pick-color]');
      for (var cs = 0; cs < colorSwatches.length; cs++) {
        colorSwatches[cs].addEventListener('click', function () {
          syncDraftFromDOM();
          editingProc.color = this.getAttribute('data-pick-color');
          renderModerator();
        });
      }

      var addStepBtn = document.getElementById('ed-add-step');
      if (addStepBtn) {
        addStepBtn.addEventListener('click', function () {
          syncDraftFromDOM();
          editingProc.steps.push({ name: '', offsetVal: 12, offsetUnit: 'hours', gender: 'all' });
          renderModerator();
        });
      }

      var sortStepsBtn = document.getElementById('ed-sort-steps');
      if (sortStepsBtn) {
        sortStepsBtn.addEventListener('click', function () {
          syncDraftFromDOM();
          editingProc.steps.sort(function (a, b) {
            var ha = a.offsetVal * (a.offsetUnit === 'days' ? 24 : 1);
            var hb = b.offsetVal * (b.offsetUnit === 'days' ? 24 : 1);
            return hb - ha; // от самого раннего к процедуре
          });
          showToast('Шаги отсортированы по времени до процедуры');
          renderModerator();
        });
      }

      var stepDelBtns = moderatorContent.querySelectorAll('[data-st-del]');
      for (var sd = 0; sd < stepDelBtns.length; sd++) {
        stepDelBtns[sd].addEventListener('click', function () {
          syncDraftFromDOM();
          if (editingProc.steps.length <= 1) {
            modFormError = 'У процедуры должен остаться хотя бы один шаг подготовки.';
            renderModerator();
            return;
          }
          var idx = parseInt(this.getAttribute('data-st-del'), 10);
          editingProc.steps.splice(idx, 1);
          modFormError = '';
          renderModerator();
        });
      }

      var cancelEd = function () {
        editingProc = null;
        modFormError = '';
        renderModerator();
      };
      var cancelBtn1 = document.getElementById('mod-editor-cancel');
      var cancelBtn2 = document.getElementById('mod-editor-cancel-top');
      if (cancelBtn1) cancelBtn1.addEventListener('click', cancelEd);
      if (cancelBtn2) cancelBtn2.addEventListener('click', cancelEd);

      var saveEdBtn = document.getElementById('mod-editor-save');
      if (saveEdBtn) {
        saveEdBtn.addEventListener('click', saveEditedProcedure);
      }
    }

    // События вкладки советов
    var addTipBtn = document.getElementById('mod-add-tip');
    if (addTipBtn) {
      addTipBtn.addEventListener('click', function () {
        editingTip = {
          isNew: true,
          id: 'tip_' + Utils.generateId(),
          category: 'Лайфхак',
          title: '',
          text: '',
          active: true
        };
        modFormError = '';
        renderModerator();
        window.scrollTo(0, 0);
      });
    }

    var resetTipsBtn = document.getElementById('mod-reset-tips');
    if (resetTipsBtn) {
      resetTipsBtn.addEventListener('click', function () {
        openConfirmModal({
          icon: '↺',
          title: 'Сбросить базу советов?',
          text: 'Вернутся 14 стандартных медицинских советов и рекомендаций для левой панели.',
          confirmText: 'Сбросить',
          onConfirm: function () {
            Storage.resetTips();
            editingTip = null;
            tipIndex = 0;
            renderTip(true);
            showToast('База советов восстановлена');
            renderModerator();
          }
        });
      });
    }

    var tipEditBtns = moderatorContent.querySelectorAll('[data-tip-edit]');
    for (var te = 0; te < tipEditBtns.length; te++) {
      tipEditBtns[te].addEventListener('click', function () {
        var id = this.getAttribute('data-tip-edit');
        var list = Storage.getTips();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            editingTip = {
              isNew: false,
              id: list[i].id,
              category: list[i].category || 'Совет',
              title: list[i].title || '',
              text: list[i].text || '',
              active: list[i].active !== false
            };
            modFormError = '';
            renderModerator();
            window.scrollTo(0, 0);
            break;
          }
        }
      });
    }

    var tipToggleBtns = moderatorContent.querySelectorAll('[data-tip-toggle]');
    for (var tt = 0; tt < tipToggleBtns.length; tt++) {
      tipToggleBtns[tt].addEventListener('click', function () {
        Storage.toggleTipActive(this.getAttribute('data-tip-toggle'));
        renderTip(false);
        showToast('Статус совета обновлён');
        renderModerator();
      });
    }

    var tipDelBtns = moderatorContent.querySelectorAll('[data-tip-del]');
    for (var td = 0; td < tipDelBtns.length; td++) {
      tipDelBtns[td].addEventListener('click', function () {
        var id = this.getAttribute('data-tip-del');
        openConfirmModal({
          icon: '🗑️',
          title: 'Удалить совет?',
          text: 'Этот совет больше не будет появляться в левой панели рекомендаций.',
          confirmText: 'Удалить',
          onConfirm: function () {
            Storage.deleteTip(id);
            if (editingTip && editingTip.id === id) editingTip = null;
            renderTip(false);
            showToast('Совет удалён');
            renderModerator();
          }
        });
      });
    }

    if (editingTip) {
      var closeTipEd = function () {
        editingTip = null;
        modFormError = '';
        renderModerator();
      };
      var tc1 = document.getElementById('tip-ed-cancel');
      var tc2 = document.getElementById('tip-ed-cancel-top');
      if (tc1) tc1.addEventListener('click', closeTipEd);
      if (tc2) tc2.addEventListener('click', closeTipEd);

      var tsBtn = document.getElementById('tip-ed-save');
      if (tsBtn) {
        tsBtn.addEventListener('click', function () {
          var tTitle = (document.getElementById('ed-tip-title').value || '').trim();
          var tCat   = (document.getElementById('ed-tip-cat').value || '').trim() || 'Подготовка';
          var tText  = (document.getElementById('ed-tip-text').value || '').trim();

          if (!tTitle || !tText) {
            editingTip.title = tTitle;
            editingTip.category = tCat;
            editingTip.text = tText;
            modFormError = 'Заполните заголовок и текст рекомендации.';
            renderModerator();
            return;
          }

          Storage.upsertTip({
            id: editingTip.id,
            category: tCat,
            title: tTitle,
            text: tText,
            active: editingTip.active !== false
          });
          editingTip = null;
          modFormError = '';
          renderTip(true);
          showToast('Совет сохранён');
          renderModerator();
        });
      }
    }
  }

  function saveEditedProcedure() {
    syncDraftFromDOM();
    if (!editingProc) return;

    var name = (editingProc.name || '').trim();
    var category = (editingProc.category || '').trim() || 'Общие процедуры';
    var description = (editingProc.description || '').trim();

    if (!name) {
      modFormError = 'Укажите название медицинской процедуры.';
      renderModerator();
      return;
    }
    if (!description) {
      modFormError = 'Добавьте краткое описание процедуры для пациента.';
      renderModerator();
      return;
    }

    var finalSteps = [];
    for (var i = 0; i < editingProc.steps.length; i++) {
      var st = editingProc.steps[i];
      var stName = (st.name || '').trim();
      if (!stName) {
        modFormError = 'Заполните название для шага №' + (i + 1) + ' или удалите пустую строку.';
        renderModerator();
        return;
      }
      var mult = st.offsetUnit === 'days' ? 24 : 1;
      var hours = Math.max(1, parseInt(st.offsetVal, 10) || 1) * mult;
      finalSteps.push({
        name: stName,
        offsetHours: -hours,
        gender: st.gender || 'all'
      });
    }

    if (finalSteps.length === 0) {
      modFormError = 'Добавьте хотя бы один шаг подготовки.';
      renderModerator();
      return;
    }

    Storage.upsertProcedure({
      id: editingProc.id,
      name: name,
      category: category,
      color: editingProc.color || 'blue',
      hidden: !!editingProc.hidden,
      description: description,
      steps: finalSteps
    });

    editingProc = null;
    modFormError = '';
    populateProcedureSelect(true);
    showToast('Процедура «' + name + '» сохранена');
    renderModerator();
    renderQuestBox();
  }

  // ═══════════ Универсальное модальное окно ═══════════
  function openConfirmModal(opts) {
    modalIcon.textContent = opts.icon || '⚠️';
    modalTitle.textContent = opts.title || 'Подтвердите действие';
    modalText.textContent = opts.text || '';
    modalConfirm.textContent = opts.confirmText || 'Подтвердить';
    modalActionCallback = opts.onConfirm || null;
    modalOverlay.style.display = '';
  }

  function closeModal() {
    modalOverlay.style.display = 'none';
    modalActionCallback = null;
  }

  // ═══════════ Toast-уведомления ═══════════
  function showToast(message) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = '✓ ' + message;
    toastWrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('toast--hide');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 300);
    }, 2600);
  }

  // ═══════════ Таймер автообновления дедлайнов (30 сек) ═══════════
  function startRefreshTimer() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(function () {
      if (currentScreen === 'home') renderHome();
      if (currentScreen === 'detail' && currentPrepId) renderDetail(currentPrepId);
      renderQuestBox();
    }, 30000);
  }

  // ═══════════ Вспомогательные функции ═══════════
  function dateKey(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + dd;
  }

  function escHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str == null ? '' : String(str)));
    return div.innerHTML;
  }

  function escAttr(str) {
    return escHtml(str).replace(/"/g, '&quot;');
  }

  // ═══════════ Запуск ═══════════
  init();
})();

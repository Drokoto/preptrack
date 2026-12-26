/**
 * Работа с localStorage.
 * Хранит пол пользователя, список подготовок, справочник процедур, советы и сессию модератора.
 */
var Storage = (function () {
  var GENDER_KEY     = 'preptrack_gender';
  var PREPS_KEY      = 'preptrack_preps';
  var PROCEDURES_KEY = 'preptrack_procedures';
  var TIPS_KEY       = 'preptrack_tips';
  var MOD_AUTH_KEY   = 'preptrack_mod_auth';

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // ═══════════ Пол ═══════════
  function getGender() {
    return localStorage.getItem(GENDER_KEY) || 'all';
  }

  function setGender(value) {
    localStorage.setItem(GENDER_KEY, value);
  }

  // ═══════════ Подготовки пользователя ═══════════
  function getPreps() {
    try {
      var data = localStorage.getItem(PREPS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  function savePreps(preps) {
    localStorage.setItem(PREPS_KEY, JSON.stringify(preps));
  }

  function addPrep(prep) {
    var preps = getPreps();
    preps.push(prep);
    savePreps(preps);
  }

  function deletePrep(id) {
    var preps = getPreps().filter(function (p) { return p.id !== id; });
    savePreps(preps);
  }

  function getPrep(id) {
    var preps = getPreps();
    for (var i = 0; i < preps.length; i++) {
      if (preps[i].id === id) return preps[i];
    }
    return null;
  }

  function updatePrep(id, updates) {
    var preps = getPreps();
    for (var i = 0; i < preps.length; i++) {
      if (preps[i].id === id) {
        for (var key in updates) {
          if (updates.hasOwnProperty(key)) {
            preps[i][key] = updates[key];
          }
        }
        break;
      }
    }
    savePreps(preps);
  }

  var cachedProcedures = null;
  var cachedTips = null;

  // ═══════════ Справочник процедур (модерация) ═══════════
  function getProcedures() {
    if (cachedProcedures) {
      PROCEDURES = cachedProcedures;
      return cachedProcedures;
    }
    try {
      var raw = localStorage.getItem(PROCEDURES_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          cachedProcedures = parsed;
          PROCEDURES = parsed;
          return parsed;
        }
      }
    } catch (e) {
      // fallback ниже
    }
    cachedProcedures = deepClone(DEFAULT_PROCEDURES);
    PROCEDURES = cachedProcedures;
    return cachedProcedures;
  }

  function saveProcedures(list) {
    cachedProcedures = list;
    PROCEDURES = list;
    localStorage.setItem(PROCEDURES_KEY, JSON.stringify(list));
  }

  function upsertProcedure(proc) {
    var list = getProcedures();
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === proc.id) {
        list[i] = proc;
        found = true;
        break;
      }
    }
    if (!found) {
      list.push(proc);
    }
    saveProcedures(list);
  }

  function deleteProcedure(id) {
    var list = getProcedures().filter(function (p) { return p.id !== id; });
    saveProcedures(list);
  }

  function toggleProcedureHidden(id) {
    var list = getProcedures();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        list[i].hidden = !list[i].hidden;
        break;
      }
    }
    saveProcedures(list);
  }

  function resetProcedures() {
    localStorage.removeItem(PROCEDURES_KEY);
    cachedProcedures = deepClone(DEFAULT_PROCEDURES);
    PROCEDURES = cachedProcedures;
    return cachedProcedures;
  }

  // ═══════════ Советы и рекомендации ═══════════
  function getTips() {
    if (cachedTips) return cachedTips;
    try {
      var raw = localStorage.getItem(TIPS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          cachedTips = parsed;
          return parsed;
        }
      }
    } catch (e) {
      // fallback ниже
    }
    cachedTips = deepClone(DEFAULT_TIPS);
    return cachedTips;
  }

  function saveTips(tips) {
    cachedTips = tips;
    localStorage.setItem(TIPS_KEY, JSON.stringify(tips));
  }

  function upsertTip(tip) {
    var list = getTips();
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === tip.id) {
        list[i] = tip;
        found = true;
        break;
      }
    }
    if (!found) {
      list.unshift(tip);
    }
    saveTips(list);
  }

  function deleteTip(id) {
    var list = getTips().filter(function (t) { return t.id !== id; });
    saveTips(list);
  }

  function toggleTipActive(id) {
    var list = getTips();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        list[i].active = list[i].active === false ? true : false;
        break;
      }
    }
    saveTips(list);
  }

  function resetTips() {
    localStorage.removeItem(TIPS_KEY);
    cachedTips = deepClone(DEFAULT_TIPS);
    return cachedTips;
  }

  // ═══════════ Авторизация модератора ═══════════
  function isModAuthed() {
    return localStorage.getItem(MOD_AUTH_KEY) === '1';
  }

  function setModAuthed(flag) {
    if (flag) {
      localStorage.setItem(MOD_AUTH_KEY, '1');
    } else {
      localStorage.removeItem(MOD_AUTH_KEY);
    }
  }

  return {
    getGender: getGender,
    setGender: setGender,
    getPreps: getPreps,
    savePreps: savePreps,
    addPrep: addPrep,
    deletePrep: deletePrep,
    getPrep: getPrep,
    updatePrep: updatePrep,
    getProcedures: getProcedures,
    saveProcedures: saveProcedures,
    upsertProcedure: upsertProcedure,
    deleteProcedure: deleteProcedure,
    toggleProcedureHidden: toggleProcedureHidden,
    resetProcedures: resetProcedures,
    getTips: getTips,
    saveTips: saveTips,
    upsertTip: upsertTip,
    deleteTip: deleteTip,
    toggleTipActive: toggleTipActive,
    resetTips: resetTips,
    isModAuthed: isModAuthed,
    setModAuthed: setModAuthed
  };
})();

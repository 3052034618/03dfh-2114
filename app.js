(function () {
  var players = [];
  var roles = [];
  var assignments = [];
  var swapHistory = [];
  var swapReviewed = true;
  var nextPlayerId = 1;
  var nextRoleId = 1;
  var selectedSwapSeat = null;
  var swapModeActive = false;
  var swapModeSourceIdx = null;
  var currentRejectReason = null;
  var currentSessionId = null;
  var currentTab = "players";
  var currentHistoryFilter = "all";
  var isSaving = false;

  var STORAGE_KEY = "juben_sha_sessions_v2";
  var PLAYER_DB_KEY = "juben_sha_player_db";
  var GENDER_LABEL = { male: "男", female: "女" };
  var CROSS_LABEL = { none: "不可反串", light: "轻度反串", full: "可反串" };
  var PREF_LABEL = { emotional: "情感线", deduction: "推理线", both: "皆可" };
  var SCREEN_LABEL = { high: "重头戏", mid: "中等", low: "轻量" };
  var LINE_LABEL = { emotional: "情感线", deduction: "推理线", both: "综合线" };
  var SLOT_LABEL = { morning: "上午场", afternoon: "下午场", evening: "晚场", midnight: "修仙场" };
  var SLOT_ORDER = { morning: 0, afternoon: 1, evening: 2, midnight: 3 };
  var REJECT_REASON_LABEL = {
    cross: "反串抗拒",
    emotional: "情感线抗拒",
    killer: "凶手压力",
    rolefit: "角色不贴脸",
    trigger: "踩雷点",
    none: "其他原因"
  };
  var REJECT_ICON = {
    cross: "🚫",
    emotional: "💔",
    killer: "🔪",
    rolefit: "😕",
    trigger: "⚡",
    none: "❓"
  };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return document.querySelectorAll(sel); }

  function showToast(msg, type) {
    var t = $("#toast");
    t.textContent = msg;
    t.className = "toast " + (type || "") + " show";
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.className = "toast"; }, 2400);
  }

  function esc(s) {
    if (s === null || s === undefined) return "";
    var d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function generateId() {
    return "s_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
  }

  function getTodayDateStr() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function getDefaultSlot() {
    var h = new Date().getHours();
    if (h < 12) return "morning";
    if (h < 17) return "afternoon";
    if (h < 22) return "evening";
    return "midnight";
  }

  function setSaveIndicator(status) {
    var ind = $("#saveIndicator");
    if (!ind) return;
    ind.className = "save-indicator " + status;
    if (status === "saving") ind.textContent = "⏳ 保存中…";
    else if (status === "error") ind.textContent = "❌ 保存失败";
    else ind.textContent = "⚡ 已自动保存";
  }

  function getAllSessions() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error("读取存档失败", e);
      setSaveIndicator("error");
      return [];
    }
  }

  function saveAllSessions(sessions) {
    try {
      isSaving = true;
      setSaveIndicator("saving");
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
      setTimeout(function () {
        isSaving = false;
        setSaveIndicator("saved");
      }, 150);
    } catch (e) {
      isSaving = false;
      setSaveIndicator("error");
      showToast("保存失败：" + e.message, "error");
    }
  }

  function getCurrentSessionData() {
    return {
      id: currentSessionId,
      name: $("#sessionName").value.trim() || "未命名车次",
      date: $("#sessionDate").value || getTodayDateStr(),
      slot: $("#sessionSlot").value || getDefaultSlot(),
      players: players,
      roles: roles,
      assignments: assignments,
      swapHistory: swapHistory,
      swapReviewed: swapReviewed !== false,
      nextPlayerId: nextPlayerId,
      nextRoleId: nextRoleId,
      updatedAt: Date.now()
    };
  }

  function saveCurrentSession(showMsg) {
    if (!currentSessionId) {
      currentSessionId = generateId();
    }
    var sessions = getAllSessions();
    var idx = sessions.findIndex(function (s) { return s.id === currentSessionId; });
    var data = getCurrentSessionData();
    if (idx >= 0) {
      sessions[idx] = data;
    } else {
      sessions.push(data);
    }
    saveAllSessions(sessions);
    renderSessionList();
    updateQuickCopyButtons();
    if (showMsg === true) showToast("已保存：" + data.name, "success");
  }

  function loadSession(sessionId) {
    var sessions = getAllSessions();
    var session = sessions.find(function (s) { return s.id === sessionId; });
    if (!session) {
      showToast("车次不存在", "error");
      return;
    }
    players = session.players || [];
    roles = session.roles || [];
    assignments = session.assignments || [];
    swapHistory = session.swapHistory || [];
    swapReviewed = session.swapReviewed === undefined ? true : !!session.swapReviewed;
    nextPlayerId = session.nextPlayerId || 1;
    nextRoleId = session.nextRoleId || 1;
    currentSessionId = session.id;
    $("#sessionName").value = session.name || "";
    $("#sessionDate").value = session.date || getTodayDateStr();
    $("#sessionSlot").value = session.slot || getDefaultSlot();
    $("#sessionSelect").value = session.id;
    swapModeActive = false;
    swapModeSourceIdx = null;
    selectedSwapSeat = null;
    currentRejectReason = null;
    renderAll();
    showToast("已载入：" + session.name, "success");
  }

  function getPreviousSession() {
    var sessions = getAllSessions();
    if (sessions.length < 2) return null;
    sessions.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    if (sessions[0].id === currentSessionId) {
      return sessions[1] || null;
    }
    return sessions[0];
  }

  function updateQuickCopyButtons() {
    var prev = getPreviousSession();
    $("#btnCopyPlayers").disabled = !prev || !prev.players || prev.players.length === 0;
    $("#btnCopyRoles").disabled = !prev || !prev.roles || prev.roles.length === 0;
  }

  function getPlayerDB() {
    try {
      var raw = localStorage.getItem(PLAYER_DB_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function savePlayerToDB(player) {
    var db = getPlayerDB();
    var existing = db.find(function (p) { return p.name === player.name; });
    if (existing) {
      existing.gender = player.gender;
      existing.crossGender = player.crossGender;
      existing.preference = player.preference;
      existing.triggers = player.triggers ? player.triggers.slice() : [];
      existing.updatedAt = Date.now();
    } else {
      db.push({
        name: player.name,
        gender: player.gender,
        crossGender: player.crossGender,
        preference: player.preference,
        triggers: player.triggers ? player.triggers.slice() : [],
        updatedAt: Date.now()
      });
    }
    try {
      localStorage.setItem(PLAYER_DB_KEY, JSON.stringify(db));
    } catch (e) { /* ignore */ }
  }

  function searchPlayerDB(query) {
    if (!query || query.length < 1) return [];
    var db = getPlayerDB();
    var q = query.toLowerCase();
    return db.filter(function (p) {
      return p.name.toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return b.updatedAt - a.updatedAt; }).slice(0, 6);
  }

  function renderPlayerSuggestions(query) {
    var list = $("#pNameSuggestions");
    if (!query || query.length < 1) {
      list.style.display = "none";
      return;
    }
    var results = searchPlayerDB(query);
    if (results.length === 0) {
      list.style.display = "none";
      return;
    }
    list.style.display = "block";
    list.innerHTML = results.map(function (p) {
      var crossTag = "cross-" + p.crossGender;
      return '<div class="autocomplete-item" data-name="' + esc(p.name) + '">' +
        '<span class="autocomplete-item-name">' + esc(p.name) + '</span>' +
        '<span class="autocomplete-item-tags">' +
          '<span class="autocomplete-item-tag ' + crossTag + '">' + CROSS_LABEL[p.crossGender] + '</span>' +
        '</span>' +
      '</div>';
    }).join("");
    list.querySelectorAll(".autocomplete-item").forEach(function (item) {
      item.addEventListener("mousedown", function (e) {
        e.preventDefault();
        var name = item.dataset.name;
        var db = getPlayerDB();
        var match = db.find(function (p) { return p.name === name; });
        if (match) {
          $("#pName").value = match.name;
          $("#pGender").value = match.gender;
          $("#pCrossGender").value = match.crossGender;
          $("#pPreference").value = match.preference;
          if (match.triggers && match.triggers.length) {
            $("#pTriggers").value = match.triggers.join("，");
          } else {
            $("#pTriggers").value = "";
          }
        }
        list.style.display = "none";
      });
    });
  }

  function renderDailyOverview() {
    var container = $("#dailyOverview");
    var sessions = getAllSessions();
    var today = getTodayDateStr();
    var todaySessions = sessions.filter(function (s) { return s.date === today; });
    if (todaySessions.length === 0) {
      container.innerHTML = '<div class="overview-empty">今天暂无排车</div>';
      return;
    }
    var slotOrder = ["morning", "afternoon", "evening", "midnight"];
    var html = "";
    slotOrder.forEach(function (slot) {
      var slotSessions = todaySessions.filter(function (s) { return s.slot === slot; });
      if (slotSessions.length === 0) return;
      var isActive = currentSessionId && slotSessions.some(function (s) { return s.id === currentSessionId; });
      var slotClass = "overview-slot" + (isActive ? " active" : "");
      var totalPlayers = 0;
      var tagsHtml = "";
      slotSessions.forEach(function (s) {
        var pCount = s.players ? s.players.length : 0;
        totalPlayers += pCount;
        var hasAssignment = s.assignments && s.assignments.length > 0;
        var hasSwapHistory = s.swapHistory && s.swapHistory.length > 0;
        var pendingReview = hasSwapHistory && s.swapReviewed === false;
        var tagClass = pendingReview ? "has-swap" : (hasAssignment ? "assigned" : "pending");
        var tagIcon = pendingReview ? "�" : (hasAssignment ? "✅" : "⏳");
        var clickAttr = 'data-session-id="' + s.id + '"';
        tagsHtml += '<span class="overview-session-tag ' + tagClass + '" ' + clickAttr + '>' + tagIcon + " " + esc(s.name) + "(" + pCount + "人)</span>";
      });
      html += '<div class="' + slotClass + '" data-slot="' + slot + '">' +
        '<div class="overview-slot-header">' +
          '<span class="overview-slot-name">' + SLOT_LABEL[slot] + '</span>' +
          '<span class="overview-slot-count">' + slotSessions.length + "车/" + totalPlayers + "人</span>" +
        '</div>' +
        '<div class="overview-slot-sessions">' + tagsHtml + "</div>" +
      "</div>";
    });
    container.innerHTML = html || '<div class="overview-empty">今天暂无排车</div>';
    container.querySelectorAll(".overview-session-tag[data-session-id]").forEach(function (tag) {
      tag.addEventListener("click", function (e) {
        e.stopPropagation();
        var sid = tag.dataset.sessionId;
        if (sid) {
          saveCurrentSession(false);
          loadSession(sid);
        }
      });
    });
    container.querySelectorAll(".overview-slot[data-slot]").forEach(function (slotEl) {
      slotEl.addEventListener("click", function () {
        var firstTag = slotEl.querySelector(".overview-session-tag[data-session-id]");
        if (firstTag) {
          var sid = firstTag.dataset.sessionId;
          if (sid) {
            saveCurrentSession(false);
            loadSession(sid);
          }
        }
      });
    });
  }

  function generateHandover() {
    if (!currentSessionId || assignments.length === 0) return "";
    var session = getCurrentSessionData();
    var cpPairs = findCpPairs();
    var html = "";
    html += "<h2>🎭 DM 交接单</h2>";
    html += "<p><strong>车次:</strong> " + esc(session.name) + " | <strong>日期:</strong> " + esc(session.date) + " | <strong>场次:</strong> " + SLOT_LABEL[session.slot] + "</p>";
    html += "<hr/>";
    html += '<div class="export-section"><h4>📋 排位结果</h4>';
    html += '<table class="export-table"><tr><th>座位</th><th>玩家</th><th>角色</th><th>适配</th><th>状态</th><th>冲突提醒</th></tr>';
    assignments.forEach(function (a, idx) {
      var p = players.find(function (x) { return x.id === a.playerId; });
      var r = roles.find(function (x) { return x.id === a.roleId; });
      if (!p || !r) return;
      var quality = a.score >= 15 ? "✅ 适配" : a.score >= 5 ? "⚠ 有风险" : "❌ 冲突";
      var status = a.locked ? '🔒 <span class="export-locked">已锁定</span>' : "系统推荐";
      var conflicts = a.conflicts.filter(function (c) { return c.type === "danger" || c.type === "warning"; }).map(function (c) {
        return '<span class="export-' + c.type + '">' + c.icon + " " + esc(c.text) + "</span>";
      }).join("；");
      html += "<tr><td>" + (idx + 1) + "</td><td>" + esc(p.name) + "(" + GENDER_LABEL[p.gender] + ")</td><td>" + esc(r.name) + "(" + GENDER_LABEL[r.gender] + ")" + (r.isKiller ? " 🔪" : "") + "</td><td>" + quality + "</td><td>" + status + "</td><td>" + (conflicts || "无") + "</td></tr>";
    });
    html += "</table></div>";
    if (cpPairs.length > 0) {
      html += '<div class="export-section"><h4>💕 CP 线路</h4>';
      cpPairs.forEach(function (pair) {
        var r1 = roles.find(function (x) { return x.id === pair.roleId1; });
        var r2 = roles.find(function (x) { return x.id === pair.roleId2; });
        var a1 = assignments.find(function (x) { return x.roleId === pair.roleId1; });
        var a2 = assignments.find(function (x) { return x.roleId === pair.roleId2; });
        var p1 = a1 ? players.find(function (x) { return x.id === a1.playerId; }) : null;
        var p2 = a2 ? players.find(function (x) { return x.id === a2.playerId; }) : null;
        if (r1 && r2 && p1 && p2) {
          var crossWarn = p1.gender !== p2.gender ? ' <span class="export-warning">(需反串)</span>' : "";
          html += "<p>" + esc(p1.name) + " ♥ " + esc(p2.name) + " [" + esc(r1.name) + " × " + esc(r2.name) + "]" + crossWarn + "</p>";
        }
      });
      html += "</div>";
    }
    if (swapHistory.length > 0) {
      html += '<div class="export-section"><h4>🔄 换位记录</h4>';
      var processedPairIds = {};
      for (var i = 0; i < swapHistory.length; i++) {
        var r = swapHistory[i];
        var pairId = r.id.replace(/_[12]$/, "");
        if (processedPairIds[pairId]) continue;
        processedPairIds[pairId] = true;
        var d = new Date(r.timestamp);
        var timeStr = d.getHours().toString().padStart(2, "0") + ":" + d.getMinutes().toString().padStart(2, "0");
        var reasonText = REJECT_REASON_LABEL[r.reason] || "其他";
        html += '<div class="export-swap-record">' +
          '<strong>' + timeStr + '</strong>　原因：' + reasonText + '<br/>' +
          '&nbsp;&nbsp;👤 ' + esc(r.playerName) + '：' + esc(r.oldRoleName) + ' → <strong>' + esc(r.newRoleName) + '</strong><br/>' +
          '&nbsp;&nbsp;👤 ' + esc(r.swappedWithPlayerName) + '：' + esc(r.newRoleName) + ' → <strong>' + esc(r.oldRoleName) + '</strong>' +
        "</div>";
      }
      html += "</div>";
    }
    return html;
  }

  function showExportModal() {
    if (!currentSessionId || assignments.length === 0) {
      showToast("请先完成排位后再导出", "error");
      return;
    }
    var html = generateHandover();
    $("#exportBody").innerHTML = html;
    $("#exportModal").style.display = "flex";
  }

  function closeExportModal() {
    $("#exportModal").style.display = "none";
  }

  function copyExportContent() {
    var body = $("#exportBody");
    var text = body.innerText;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast("交接单已复制到剪贴板", "success");
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("交接单已复制到剪贴板", "success");
    } catch (e) {
      showToast("复制失败，请手动选择复制", "error");
    }
    document.body.removeChild(ta);
  }

  function printExport() {
    window.print();
  }

  function initExport() {
    $("#btnExport").addEventListener("click", showExportModal);
    $("#btnCloseExport").addEventListener("click", closeExportModal);
    $("#btnCopyExport").addEventListener("click", copyExportContent);
    $("#btnPrintExport").addEventListener("click", printExport);
    $("#exportModal").addEventListener("click", function (e) {
      if (e.target === $("#exportModal")) closeExportModal();
    });
  }

  function initPlayerAutocomplete() {
    var nameInput = $("#pName");
    var suggestionList = $("#pNameSuggestions");
    nameInput.addEventListener("input", function () {
      renderPlayerSuggestions(nameInput.value.trim());
    });
    nameInput.addEventListener("blur", function () {
      setTimeout(function () { suggestionList.style.display = "none"; }, 200);
    });
    nameInput.addEventListener("focus", function () {
      if (nameInput.value.trim().length > 0) {
        renderPlayerSuggestions(nameInput.value.trim());
      }
    });
  }

  function copyPreviousPlayers() {
    var prev = getPreviousSession();
    if (!prev || !prev.players || prev.players.length === 0) {
      showToast("没有可复制的上一车玩家", "error");
      return;
    }
    var newPlayers = prev.players.map(function (p) {
      return {
        id: nextPlayerId++,
        name: p.name,
        gender: p.gender,
        crossGender: p.crossGender,
        preference: p.preference,
        triggers: p.triggers ? p.triggers.slice() : []
      };
    });
    players = players.concat(newPlayers);
    (function ensureOnlyNewSaved() {
      var db = getPlayerDB();
      newPlayers.forEach(function (p) {
        var exists = db.some(function (d) { return d.name === p.name; });
        if (!exists) savePlayerToDB(p);
      });
    })();
    assignments = [];
    renderAll();
    saveCurrentSession(false);
    showToast("已复制 " + newPlayers.length + " 位玩家", "success");
  }

  function copyPreviousRoles() {
    var prev = getPreviousSession();
    if (!prev || !prev.roles || prev.roles.length === 0) {
      showToast("没有可复制的上一车角色", "error");
      return;
    }
    var idMap = {};
    var newRoles = prev.roles.map(function (r) {
      var newId = nextRoleId++;
      idMap[r.id] = newId;
      return {
        id: newId,
        name: r.name,
        gender: r.gender,
        screenTime: r.screenTime,
        lineType: r.lineType,
        cpPartnerId: null,
        isKiller: r.isKiller,
        hasKeyClue: r.hasKeyClue,
        tags: r.tags ? r.tags.slice() : []
      };
    });
    prev.roles.forEach(function (r, idx) {
      if (r.cpPartnerId && idMap[r.cpPartnerId]) {
        newRoles[idx].cpPartnerId = idMap[r.cpPartnerId];
      }
    });
    roles = roles.concat(newRoles);
    assignments = [];
    renderAll();
    saveCurrentSession(false);
    showToast("已复制 " + newRoles.length + " 个角色", "success");
  }

  function renderSessionList() {
    var sessions = getAllSessions();
    var sel = $("#sessionSelect");
    sel.innerHTML = '<option value="">选择车次…</option>';
    var byDate = {};
    sessions.forEach(function (s) {
      var d = s.date || getTodayDateStr();
      if (!byDate[d]) byDate[d] = [];
      byDate[d].push(s);
    });
    var dates = Object.keys(byDate).sort().reverse();
    dates.forEach(function (d) {
      var group = document.createElement("optgroup");
      group.label = d;
      var daySessions = byDate[d].sort(function (a, b) { return (SLOT_ORDER[a.slot] || 0) - (SLOT_ORDER[b.slot] || 0); });
      daySessions.forEach(function (s) {
        var opt = document.createElement("option");
        opt.value = s.id;
        var slotText = SLOT_LABEL[s.slot] || "";
        var playerCount = s.players ? s.players.length : 0;
        opt.textContent = slotText + " · " + s.name + " (" + playerCount + "人)";
        group.appendChild(opt);
      });
      sel.appendChild(group);
    });
    if (currentSessionId) {
      sel.value = currentSessionId;
    }
    $("#btnDeleteSession").disabled = !currentSessionId;
    renderDailyOverview();
  }

  function createNewSession() {
    saveCurrentSession(false);
    players = [];
    roles = [];
    assignments = [];
    swapHistory = [];
    swapReviewed = true;
    nextPlayerId = 1;
    nextRoleId = 1;
    currentSessionId = generateId();
    swapModeActive = false;
    swapModeSourceIdx = null;
    selectedSwapSeat = null;
    currentRejectReason = null;
    $("#sessionName").value = "";
    $("#sessionDate").value = getTodayDateStr();
    $("#sessionSlot").value = getDefaultSlot();
    renderAll();
    showToast("已新建车次", "success");
    setTimeout(function () { $("#sessionName").focus(); }, 100);
  }

  function deleteCurrentSession() {
    if (!currentSessionId) {
      showToast("没有可删除的车次", "error");
      return;
    }
    if (!confirm("确定要删除当前车次吗？此操作不可撤销。")) return;
    var sessions = getAllSessions();
    var session = sessions.find(function (s) { return s.id === currentSessionId; });
    var name = session ? session.name : "该车次";
    sessions = sessions.filter(function (s) { return s.id !== currentSessionId; });
    saveAllSessions(sessions);
    players = [];
    roles = [];
    assignments = [];
    swapHistory = [];
    nextPlayerId = 1;
    nextRoleId = 1;
    currentSessionId = null;
    swapModeActive = false;
    swapModeSourceIdx = null;
    selectedSwapSeat = null;
    currentRejectReason = null;
    $("#sessionName").value = "";
    $("#sessionDate").value = getTodayDateStr();
    $("#sessionSlot").value = getDefaultSlot();
    renderAll();
    showToast("已删除：" + name, "error");
  }

  function initSessionManager() {
    $("#sessionSelect").addEventListener("change", function () {
      var val = this.value;
      if (val) {
        saveCurrentSession(false);
        loadSession(val);
      }
    });
    $("#btnNewSession").addEventListener("click", createNewSession);
    $("#btnDeleteSession").addEventListener("click", deleteCurrentSession);
    $("#btnCopyPlayers").addEventListener("click", copyPreviousPlayers);
    $("#btnCopyRoles").addEventListener("click", copyPreviousRoles);
    $("#sessionName").addEventListener("change", function () { saveCurrentSession(false); });
    $("#sessionDate").addEventListener("change", function () { saveCurrentSession(false); });
    $("#sessionSlot").addEventListener("change", function () { saveCurrentSession(false); });
    window.addEventListener("beforeunload", function () {
      if (currentSessionId) saveCurrentSession(false);
    });
  }

  function switchTab(tabName) {
    currentTab = tabName;
    $$(".nav-btn").forEach(function (b) {
      b.classList.remove("active");
      if (b.dataset.tab === tabName) b.classList.add("active");
    });
    $$(".tab-panel").forEach(function (p) {
      p.classList.remove("active");
    });
    var target = $("#tab-" + tabName);
    if (target) target.classList.add("active");
    if (tabName === "swap") renderSwapTab();
    if (tabName === "history") renderHistoryTab();
  }

  function initNav() {
    $$(".nav-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var tab = btn.dataset.tab;
        if (tab) switchTab(tab);
      });
    });
    document.addEventListener("click", function (e) {
      var navBtn = e.target.closest(".nav-btn");
      if (navBtn && navBtn.dataset.tab) {
        e.preventDefault();
        switchTab(navBtn.dataset.tab);
      }
    }, true);
  }

  function initPlayerForm() {
    $("#playerForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#pName").value.trim();
      var gender = $("#pGender").value;
      var crossGender = $("#pCrossGender").value;
      var preference = $("#pPreference").value;
      var triggers = $("#pTriggers").value.trim();
      if (!name || !gender || !crossGender || !preference) return;
      players.push({
        id: nextPlayerId++,
        name: name,
        gender: gender,
        crossGender: crossGender,
        preference: preference,
        triggers: triggers ? triggers.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean) : []
      });
      var db = getPlayerDB();
      var exists = db.some(function (p) { return p.name === name; });
      if (!exists) {
        savePlayerToDB(players[players.length - 1]);
      } else {
        showToast("常客信息：已按当前车临时录入，可点卡片【💾】更新档案", "warning", 3000);
      }
      assignments = [];
      $("#playerForm").reset();
      renderPlayers();
      updateAssignSection();
      saveCurrentSession(false);
      showToast("玩家 " + name + " 已添加", "success");
    });
  }

  function renderPlayers(filter) {
    var container = $("#playerCards");
    var empty = $("#playerEmpty");
    var count = $("#playerCount");
    var filtered = players;
    if (filter === "male") filtered = players.filter(function (p) { return p.gender === "male"; });
    else if (filter === "female") filtered = players.filter(function (p) { return p.gender === "female"; });
    else if (filter === "cross") filtered = players.filter(function (p) { return p.crossGender !== "none"; });
    count.textContent = players.length;
    if (filtered.length === 0) {
      container.innerHTML = "";
      empty.style.display = "flex";
      return;
    }
    empty.style.display = "none";
    container.innerHTML = filtered.map(function (p) {
      var crossTag = "tag-cross-" + p.crossGender;
      var prefTag = "tag-" + p.preference;
      var triggerHtml = "";
      if (p.triggers.length) {
        triggerHtml = '<div class="triggers-row"><div class="triggers-label">雷点:</div><div class="tag-list">' +
          p.triggers.map(function (t) { return '<span class="tag tag-trigger">⚡' + esc(t) + '</span>'; }).join("") +
          "</div></div>";
      }
      return '<div class="player-card" data-id="' + p.id + '">' +
        '<div class="player-card-header">' +
          '<span class="player-name">' + esc(p.name) + '</span>' +
          '<span class="player-gender ' + p.gender + '">' + (p.gender === "male" ? "♂" : "♀") + '</span>' +
          '<div style="display:flex;gap:4px;">' +
            '<button class="btn-update-db" data-id="' + p.id + '" title="更新到常客档案" style="background:none;border:none;color:var(--text-secondary);cursor:pointer;padding:2px 4px;border-radius:4px;">💾</button>' +
            '<button class="btn-remove" data-id="' + p.id + '" title="移除" style="background:none;border:none;color:var(--danger);cursor:pointer;padding:2px 4px;border-radius:4px;">✕</button>' +
          "</div>" +
        "</div>" +
        '<div class="tag-list">' +
          '<span class="tag ' + crossTag + '">' + CROSS_LABEL[p.crossGender] + '</span>' +
          '<span class="tag ' + prefTag + '">' + PREF_LABEL[p.preference] + '</span>' +
        "</div>" +
        triggerHtml +
      "</div>";
    }).join("");
    container.querySelectorAll(".btn-remove").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var id = parseInt(btn.dataset.id);
        var p = players.find(function (x) { return x.id === id; });
        players = players.filter(function (x) { return x.id !== id; });
        assignments = [];
        renderPlayers();
        updateAssignSection();
        saveCurrentSession(false);
        if (p) showToast("已移除 " + p.name, "error");
      });
    });
    container.querySelectorAll(".btn-update-db").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var id = parseInt(btn.dataset.id);
        var p = players.find(function (x) { return x.id === id; });
        if (!p) return;
        savePlayerToDB(p);
        showToast(p.name + " 的资料已更新到常客库", "success");
      });
    });
  }

  function initFilter() {
    $$(".filter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".filter-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        if (btn.closest("#tab-history")) {
          currentHistoryFilter = btn.dataset.filter;
          renderHistoryList();
        } else {
          renderPlayers(btn.dataset.filter);
        }
      });
    });
  }

  function initRoleForm() {
    $("#roleForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#rName").value.trim();
      var gender = $("#rGender").value;
      var screenTime = $("#rScreenTime").value;
      var lineType = $("#rLineType").value;
      var cpPartner = $("#rCpPartner").value;
      var isKiller = $("#rIsKiller").checked;
      var hasKeyClue = $("#rHasKeyClue").checked;
      var tags = $("#rTags").value.trim();
      if (!name || !gender || !screenTime || !lineType) return;
      var role = {
        id: nextRoleId++,
        name: name,
        gender: gender,
        screenTime: screenTime,
        lineType: lineType,
        cpPartnerId: cpPartner ? parseInt(cpPartner) : null,
        isKiller: isKiller,
        hasKeyClue: hasKeyClue,
        tags: tags ? tags.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean) : []
      };
      roles.push(role);
      assignments = [];
      $("#roleForm").reset();
      renderRoles();
      updateCpSelect();
      updateAssignSection();
      saveCurrentSession(false);
      showToast("角色 " + name + " 已添加", "success");
    });
  }

  function renderRoles() {
    var container = $("#roleCards");
    var empty = $("#roleEmpty");
    var count = $("#roleCount");
    count.textContent = roles.length;
    if (roles.length === 0) {
      container.innerHTML = "";
      empty.style.display = "flex";
      return;
    }
    empty.style.display = "none";
    container.innerHTML = roles.map(function (r) {
      var badges = "";
      if (r.isKiller) badges += '<span class="badge badge-killer">凶手</span>';
      if (r.hasKeyClue) badges += '<span class="badge badge-clue">线索</span>';
      var cpHtml = "";
      if (r.cpPartnerId) {
        var partner = roles.find(function (x) { return x.id === r.cpPartnerId; });
        if (partner) cpHtml = '<div class="role-cp-link">💕 CP: ' + esc(partner.name) + "</div>";
      }
      var tagsHtml = r.tags.length ? r.tags.map(function (t) { return '<span class="tag tag-both">' + esc(t) + "</span>"; }).join("") : "";
      return '<div class="role-card" data-id="' + r.id + '">' +
        '<div class="role-card-header">' +
          '<span class="role-name">' + esc(r.name) + '</span>' +
          '<div class="role-badges">' + badges +
            '<button class="btn-remove" data-id="' + r.id + '" title="移除" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:16px;padding:2px 6px;">✕</button>' +
          "</div>" +
        "</div>" +
        '<div class="role-meta">' +
          '<span class="meta-item">性别: <span>' + GENDER_LABEL[r.gender] + "</span></span>" +
          '<span class="meta-item">戏份: <span>' + SCREEN_LABEL[r.screenTime] + "</span></span>" +
          '<span class="meta-item">线路: <span>' + LINE_LABEL[r.lineType] + "</span></span>" +
        "</div>" +
        (tagsHtml ? '<div class="tag-list" style="margin-top:8px">' + tagsHtml + "</div>" : "") +
        cpHtml +
      "</div>";
    }).join("");
    container.querySelectorAll(".btn-remove").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var id = parseInt(btn.dataset.id);
        roles.forEach(function (r) { if (r.cpPartnerId === id) r.cpPartnerId = null; });
        var r = roles.find(function (x) { return x.id === id; });
        roles = roles.filter(function (x) { return x.id !== id; });
        assignments = [];
        renderRoles();
        updateCpSelect();
        updateAssignSection();
        saveCurrentSession(false);
        if (r) showToast("已移除 " + r.name, "error");
      });
    });
  }

  function updateCpSelect() {
    var sel = $("#rCpPartner");
    var current = sel.value;
    sel.innerHTML = '<option value="">无 / 暂不指定</option>';
    roles.forEach(function (r) {
      var opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = r.name + " (" + GENDER_LABEL[r.gender] + ")";
      sel.appendChild(opt);
    });
    if (current && roles.find(function (r) { return r.id === parseInt(current); })) sel.value = current;
  }

  function updateAssignSection() {
    var sec = $("#assignSection");
    if (players.length > 0 && roles.length > 0 && players.length === roles.length) {
      sec.style.display = "block";
    } else {
      sec.style.display = "none";
    }
    var btnAuto = $("#btnAutoAssign");
    var btnReAuto = $("#btnReAutoAssign");
    var btnClearLocks = $("#btnClearLocks");
    if (assignments.length > 0) {
      btnAuto.style.display = "none";
      btnReAuto.style.display = "inline-block";
      btnClearLocks.style.display = "inline-block";
    } else {
      btnAuto.style.display = "inline-block";
      btnReAuto.style.display = "none";
      btnClearLocks.style.display = "none";
    }
  }

  function scoreAssignment(player, role) {
    var score = 0;
    var conflicts = [];
    if (player.gender === role.gender) {
      score += 10;
    } else {
      if (player.crossGender === "none") {
        score -= 50;
        conflicts.push({ type: "danger", icon: "🚫", text: "性别冲突：玩家不可反串，角色为" + GENDER_LABEL[role.gender] + "性" });
      } else if (player.crossGender === "light") {
        score -= 5;
        conflicts.push({ type: "warning", icon: "⚠️", text: "轻度反串：玩家为" + GENDER_LABEL[player.gender] + "，角色为" + GENDER_LABEL[role.gender] });
        if (role.screenTime === "high") {
          score -= 8;
          conflicts.push({ type: "warning", icon: "⚠️", text: "重头戏 + 反串可能体验不佳" });
        }
      } else {
        score += 2;
        conflicts.push({ type: "info", icon: "🔀", text: "反串：玩家为" + GENDER_LABEL[player.gender] + "，角色为" + GENDER_LABEL[role.gender] });
      }
    }
    if (player.preference === role.lineType || player.preference === "both") {
      score += 8;
    } else if (player.preference === "emotional" && role.lineType === "deduction") {
      score -= 6;
      conflicts.push({ type: "warning", icon: "💔", text: "偏好冲突：玩家想玩情感线，角色为推理线" });
    } else if (player.preference === "deduction" && role.lineType === "emotional") {
      score -= 6;
      conflicts.push({ type: "warning", icon: "🧩", text: "偏好冲突：玩家想玩推理线，角色为情感线" });
    } else if (role.lineType === "both") {
      score += 4;
    }
    if (role.isKiller) {
      if (player.preference === "deduction" || player.preference === "both") {
        score += 5;
      } else {
        score -= 4;
        conflicts.push({ type: "info", icon: "🔪", text: "凶手位：情感玩家拿凶手可能压力大" });
      }
    }
    if (role.hasKeyClue) {
      if (player.preference === "deduction" || player.preference === "both") {
        score += 4;
      } else {
        score -= 2;
      }
    }
    if (role.screenTime === "high" && player.preference === "emotional") score += 3;
    if (role.screenTime === "high" && player.preference === "deduction") score -= 1;
    if (role.screenTime === "low" && player.preference === "emotional") score -= 2;
    return { score: score, conflicts: conflicts };
  }

  function findBestAssignment() {
    if (players.length !== roles.length || players.length === 0) return [];
    var n = players.length;
    var lockedPairs = [];
    var lockedPlayerIds = {};
    var lockedRoleIds = {};
    for (var i = 0; i < assignments.length; i++) {
      var a = assignments[i];
      if (a && a.locked) {
        lockedPairs.push({ playerId: a.playerId, roleId: a.roleId });
        lockedPlayerIds[a.playerId] = true;
        lockedRoleIds[a.roleId] = true;
      }
    }
    var freeRoleIdxs = [];
    for (var ri = 0; ri < n; ri++) {
      if (!lockedRoleIds[roles[ri].id]) {
        freeRoleIdxs.push(ri);
      }
    }
    var freePlayers = [];
    for (var pi = 0; pi < n; pi++) {
      if (!lockedPlayerIds[players[pi].id]) freePlayers.push(pi);
    }
    var result = [];
    for (var ri2 = 0; ri2 < n; ri2++) {
      result.push({ playerId: null, roleId: roles[ri2].id, score: 0, conflicts: [], locked: false });
    }
    lockedPairs.forEach(function (pair) {
      var rIdx = roles.findIndex(function (r) { return r.id === pair.roleId; });
      var pIdx = players.findIndex(function (p) { return p.id === pair.playerId; });
      if (rIdx >= 0 && pIdx >= 0) {
        var res = scoreAssignment(players[pIdx], roles[rIdx]);
        result[rIdx] = {
          playerId: pair.playerId,
          roleId: pair.roleId,
          score: res.score,
          conflicts: res.conflicts,
          locked: true
        };
      }
    });
    if (freePlayers.length === 0) return result;
    var m = freePlayers.length;
    if (freeRoleIdxs.length !== m) return result;
    var bestPerm = null;
    var bestScore = -Infinity;
    var perm = [];
    for (var j = 0; j < m; j++) perm.push(j);
    function calcScore(p) {
      var total = 0;
      for (var k = 0; k < m; k++) {
        total += scoreAssignment(players[freePlayers[p[k]]], roles[freeRoleIdxs[k]]).score;
      }
      return total;
    }
    function permute(arr, l) {
      if (l === arr.length - 1) {
        var s = calcScore(arr);
        if (s > bestScore) { bestScore = s; bestPerm = arr.slice(); }
        return;
      }
      for (var ii = l; ii < arr.length; ii++) {
        var tmp = arr[l]; arr[l] = arr[ii]; arr[ii] = tmp;
        permute(arr, l + 1);
        tmp = arr[l]; arr[l] = arr[ii]; arr[ii] = tmp;
      }
    }
    if (m <= 8) {
      permute(perm, 0);
    } else {
      bestPerm = perm.slice();
      var used = {};
      for (var fri = 0; fri < m; fri++) {
        var bestPi = -1;
        var bestPs = -Infinity;
        for (var fpi = 0; fpi < m; fpi++) {
          if (used[fpi]) continue;
          var sc = scoreAssignment(players[freePlayers[fpi]], roles[freeRoleIdxs[fri]]).score;
          if (sc > bestPs) { bestPs = sc; bestPi = fpi; }
        }
        bestPerm[fri] = bestPi;
        used[bestPi] = true;
      }
    }
    for (var fri2 = 0; fri2 < m; fri2++) {
      var pIdx2 = freePlayers[bestPerm[fri2]];
      var rIdx2 = freeRoleIdxs[fri2];
      var res2 = scoreAssignment(players[pIdx2], roles[rIdx2]);
      result[rIdx2] = {
        playerId: players[pIdx2].id,
        roleId: roles[rIdx2].id,
        score: res2.score,
        conflicts: res2.conflicts,
        locked: false
      };
    }
    return result;
  }

  function toggleLock(idx) {
    if (!assignments[idx]) return;
    assignments[idx].locked = !assignments[idx].locked;
    renderAssignments();
    saveCurrentSession(false);
    if (assignments[idx].locked) {
      showToast("座位 " + (idx + 1) + " 已锁定", "success");
    } else {
      showToast("座位 " + (idx + 1) + " 已解锁", "success");
    }
  }

  function clearAllLocks() {
    if (!confirm("确定要清除所有座位的锁定状态吗？")) return;
    assignments.forEach(function (a) { a.locked = false; });
    renderAssignments();
    saveCurrentSession(false);
    showToast("已清除所有锁定", "success");
  }

  function renderAssignments() {
    var container = $("#assignResult");
    if (assignments.length === 0) { container.innerHTML = ""; return; }
    var cpPairs = findCpPairs();
    container.innerHTML = assignments.map(function (a, idx) {
      var p = players.find(function (x) { return x.id === a.playerId; });
      var r = roles.find(function (x) { return x.id === a.roleId; });
      if (!p || !r) return "";
      var hasConflict = a.conflicts.some(function (c) { return c.type === "danger" || c.type === "warning"; });
      var cardClass = hasConflict ? "has-conflict" : "no-conflict";
      if (a.locked) cardClass += " locked";
      if (swapModeActive) cardClass += " swap-mode";
      if (swapModeActive && idx === swapModeSourceIdx) cardClass += " swap-source";
      if (swapModeActive && swapModeSourceIdx !== null && idx !== swapModeSourceIdx) cardClass += " swap-target";
      var conflictHtml = "";
      if (a.conflicts.length) {
        conflictHtml = '<div class="conflict-list">' +
          a.conflicts.map(function (c) {
            return '<div class="conflict-item ' + c.type + '"><span class="conflict-icon">' + c.icon + "</span>" + esc(c.text) + "</div>";
          }).join("") +
        "</div>";
      }
      var quality = a.score >= 15 ? "good" : a.score >= 5 ? "warn" : "bad";
      var qualityText = a.score >= 15 ? "适配度高 ✓" : a.score >= 5 ? "有风险 ⚠" : "冲突大 ✗";
      var cpInfo = "";
      cpPairs.forEach(function (pair) {
        if (pair.roleId1 === r.id || pair.roleId2 === r.id) {
          var otherRole = roles.find(function (x) { return x.id === (pair.roleId1 === r.id ? pair.roleId2 : pair.roleId1); });
          var otherAssign = assignments.find(function (x) { return x.roleId === otherRole.id; });
          var otherPlayer = otherAssign ? players.find(function (x) { return x.id === otherAssign.playerId; }) : null;
          if (otherPlayer) {
            cpInfo += '<div class="cp-line"><span>' + esc(p.name) + '</span><div class="cp-connector"></div><span>' + esc(otherPlayer.name) + '</span></div>';
          }
        }
      });
      var playerTags = "";
      playerTags += '<span class="tag tag-cross-' + p.crossGender + '" style="font-size:10px;padding:1px 6px">' + CROSS_LABEL[p.crossGender] + "</span>";
      playerTags += '<span class="tag tag-' + p.preference + '" style="font-size:10px;padding:1px 6px">' + PREF_LABEL[p.preference] + "</span>";
      var upDisabled = (idx === 0 || a.locked) ? "disabled" : "";
      var downDisabled = (idx === assignments.length - 1 || a.locked) ? "disabled" : "";
      var swapBtnActive = swapModeActive ? "active" : "";
      var lockBtnActive = a.locked ? "active" : "";
      var lockIcon = a.locked ? "🔒" : "🔓";
      var lockedBadge = a.locked ? '<div class="locked-badge"><span class="lock-icon">🔒</span>已锁定</div>' : "";
      return '<div class="assign-card ' + cardClass + '" data-idx="' + idx + '">' +
        '<div class="assign-seat-num">座位 ' + (idx + 1) + "</div>" +
        lockedBadge +
        '<button class="lock-btn ' + lockBtnActive + '" title="锁定/解锁座位" data-idx="' + idx + '">' + lockIcon + '</button>' +
        '<button class="swap-toggle-btn ' + swapBtnActive + '" title="选择对调座位" data-idx="' + idx + '" ' + (a.locked ? "disabled" : "") + '>↔️</button>' +
        '<div class="seat-controls">' +
          '<button class="seat-control-btn" data-action="up" data-idx="' + idx + '" title="上移" ' + upDisabled + '>↑</button>' +
          '<button class="seat-control-btn" data-action="down" data-idx="' + idx + '" title="下移" ' + downDisabled + '>↓</button>' +
        "</div>" +
        '<div class="assign-player">' +
          '<div class="assign-avatar ' + p.gender + '">' + (p.gender === "male" ? "♂" : "♀") + "</div>" +
          '<div class="assign-player-info">' +
            '<div class="assign-player-name">' + esc(p.name) + "</div>" +
            '<div class="assign-player-tags">' + playerTags + "</div>" +
          "</div>" +
        "</div>" +
        '<div class="assign-role-name">' + esc(r.name) + " (" + GENDER_LABEL[r.gender] + ")" +
          (r.isKiller ? ' <span style="color:var(--danger)">🔪</span>' : "") +
          (r.hasKeyClue ? ' <span style="color:var(--warning)">🔑</span>' : "") +
        "</div>" +
        '<div class="assign-role-tags">' +
          '<span class="tag tag-' + r.lineType + '" style="font-size:10px;padding:1px 6px">' + LINE_LABEL[r.lineType] + "</span>" +
          '<span class="mini-tag ' + (r.screenTime === "high" ? "warn" : r.screenTime === "low" ? "" : "conflict") + '">' + SCREEN_LABEL[r.screenTime] + "</span>" +
        "</div>" +
        cpInfo +
        conflictHtml +
        '<div class="assign-quality quality-' + quality + '">' + qualityText + " (得分:" + a.score + ")</div>" +
      "</div>";
    }).join("");
    bindSeatControls();
  }

  function bindSeatControls() {
    $("#assignResult").querySelectorAll(".seat-control-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var idx = parseInt(btn.dataset.idx);
        var action = btn.dataset.action;
        if (action === "up" && idx > 0) {
          moveSeat(idx, idx - 1);
        } else if (action === "down" && idx < assignments.length - 1) {
          moveSeat(idx, idx + 1);
        }
      });
    });
    $("#assignResult").querySelectorAll(".swap-toggle-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (btn.disabled) return;
        var idx = parseInt(btn.dataset.idx);
        toggleSwapMode(idx);
      });
    });
    $("#assignResult").querySelectorAll(".lock-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var idx = parseInt(btn.dataset.idx);
        toggleLock(idx);
      });
    });
    $("#assignResult").querySelectorAll(".assign-card").forEach(function (card) {
      card.addEventListener("click", function (e) {
        if (!swapModeActive) return;
        e.stopPropagation();
        var idx = parseInt(card.dataset.idx);
        if (assignments[idx] && assignments[idx].locked) {
          showToast("该座位已锁定，无法对调", "error");
          return;
        }
        if (swapModeSourceIdx !== null && idx !== swapModeSourceIdx) {
          if (assignments[swapModeSourceIdx] && assignments[swapModeSourceIdx].locked) {
            showToast("源座位已锁定，无法对调", "error");
            return;
          }
          moveSeat(swapModeSourceIdx, idx, true);
          swapModeActive = false;
          swapModeSourceIdx = null;
          renderAssignments();
        } else if (idx === swapModeSourceIdx) {
          swapModeActive = false;
          swapModeSourceIdx = null;
          renderAssignments();
        }
      });
    });
  }

  function toggleSwapMode(idx) {
    if (!swapModeActive) {
      swapModeActive = true;
      swapModeSourceIdx = idx;
      showToast("请点击另一个座位完成对调（锁定座位不可动）", "success");
    } else if (swapModeSourceIdx === idx) {
      swapModeActive = false;
      swapModeSourceIdx = null;
    } else {
      moveSeat(swapModeSourceIdx, idx, true);
      swapModeActive = false;
      swapModeSourceIdx = null;
    }
    renderAssignments();
  }

  function moveSeat(fromIdx, toIdx, isSwap) {
    if (fromIdx === toIdx) return;
    if (assignments[fromIdx] && assignments[fromIdx].locked) {
      showToast("源座位已锁定，无法移动", "error");
      return;
    }
    if (assignments[toIdx] && assignments[toIdx].locked) {
      showToast("目标座位已锁定，无法移动", "error");
      return;
    }
    var tmp = assignments[fromIdx];
    if (isSwap) {
      assignments[fromIdx] = assignments[toIdx];
      assignments[toIdx] = tmp;
      var a1 = assignments[fromIdx];
      var p1 = players.find(function (x) { return x.id === a1.playerId; });
      var r1 = roles.find(function (x) { return x.id === a1.roleId; });
      var res1 = scoreAssignment(p1, r1);
      assignments[fromIdx].score = res1.score;
      assignments[fromIdx].conflicts = res1.conflicts;
      var a2 = assignments[toIdx];
      var p2 = players.find(function (x) { return x.id === a2.playerId; });
      var r2 = roles.find(function (x) { return x.id === a2.roleId; });
      var res2 = scoreAssignment(p2, r2);
      assignments[toIdx].score = res2.score;
      assignments[toIdx].conflicts = res2.conflicts;
      showToast("已对调座位 " + (fromIdx + 1) + " ↔ " + (toIdx + 1), "success");
    } else {
      if (fromIdx < toIdx) {
        for (var i = fromIdx; i < toIdx; i++) {
          if (assignments[i + 1] && assignments[i + 1].locked) {
            showToast("座位 " + (i + 2) + " 已锁定，无法移动", "error");
            return;
          }
          assignments[i] = assignments[i + 1];
        }
      } else {
        for (var j = fromIdx; j > toIdx; j--) {
          if (assignments[j - 1] && assignments[j - 1].locked) {
            showToast("座位 " + j + " 已锁定，无法移动", "error");
            return;
          }
          assignments[j] = assignments[j - 1];
        }
      }
      assignments[toIdx] = tmp;
      for (var k = 0; k < assignments.length; k++) {
        var a = assignments[k];
        var p = players.find(function (x) { return x.id === a.playerId; });
        var r = roles.find(function (x) { return x.id === a.roleId; });
        var res = scoreAssignment(p, r);
        a.score = res.score;
        a.conflicts = res.conflicts;
      }
      var dir = fromIdx < toIdx ? "下移" : "上移";
      showToast("座位 " + (fromIdx + 1) + " 已" + dir + "到位置 " + (toIdx + 1), "success");
    }
    renderAssignments();
    if ($("#tab-swap").classList.contains("active")) {
      renderSwapSeats();
    }
    saveCurrentSession(false);
  }

  function findCpPairs() {
    var pairs = [];
    var seen = {};
    roles.forEach(function (r) {
      if (r.cpPartnerId && !seen[r.id + "-" + r.cpPartnerId] && !seen[r.cpPartnerId + "-" + r.id]) {
        var partner = roles.find(function (x) { return x.id === r.cpPartnerId; });
        if (partner) {
          pairs.push({ roleId1: r.id, roleId2: partner.id });
          seen[r.id + "-" + r.cpPartnerId] = true;
        }
      }
    });
    return pairs;
  }

  function initAutoAssign() {
    $("#btnAutoAssign").addEventListener("click", function () {
      runAutoAssign();
    });
    $("#btnReAutoAssign").addEventListener("click", function () {
      var hasLocked = assignments.some(function (a) { return a.locked; });
      var msg = hasLocked
        ? "重新排位将保留锁定座位，覆盖其他手动调整的结果，确定继续？"
        : "重新排位将覆盖当前手动调整的结果，确定继续？";
      if (!confirm(msg)) return;
      runAutoAssign();
    });
    $("#btnClearLocks").addEventListener("click", clearAllLocks);
  }

  function runAutoAssign() {
    if (players.length !== roles.length) {
      showToast("玩家数(" + players.length + ")与角色数(" + roles.length + ")不一致", "error");
      return;
    }
    if (players.length === 0) {
      showToast("请先添加玩家和角色", "error");
      return;
    }
    assignments = findBestAssignment();
    swapModeActive = false;
    swapModeSourceIdx = null;
    renderAssignments();
    updateAssignSection();
    saveCurrentSession(false);
    var lockedCount = assignments.filter(function (a) { return a.locked; }).length;
    if (lockedCount > 0) {
      showToast("排位完成！共 " + assignments.length + " 个座位（已保留 " + lockedCount + " 个锁定座位）", "success");
    } else {
      showToast("排位完成！共 " + assignments.length + " 个座位", "success");
    }
  }

  function renderSwapTab() {
    var noAssign = $("#swapNoAssign");
    var content = $("#swapContent");
    selectedSwapSeat = null;
    currentRejectReason = null;
    $("#swapDetail").style.display = "none";
    clearRejectReasonSelection();
    if (assignments.length === 0) {
      noAssign.style.display = "flex";
      content.style.display = "none";
      return;
    }
    noAssign.style.display = "none";
    content.style.display = "block";
    renderSwapSeats();
  }

  function renderSwapSeats() {
    var container = $("#swapSeats");
    container.innerHTML = assignments.map(function (a, idx) {
      var p = players.find(function (x) { return x.id === a.playerId; });
      var r = roles.find(function (x) { return x.id === a.roleId; });
      if (!p || !r) return "";
      var hasConflict = a.conflicts.some(function (c) { return c.type === "danger" || c.type === "warning"; });
      var conflictMini = a.conflicts.map(function (c) {
        return '<span class="mini-tag ' + (c.type === "danger" ? "conflict" : "warn") + '">' + c.icon + " " + esc(c.text.substring(0, 12)) + "</span>";
      }).join(" ");
      var lockedBadge = a.locked ? '<span class="mini-tag warn" style="position:absolute;top:8px;right:12px;">🔒 锁定</span>' : "";
      return '<div class="swap-seat" data-idx="' + idx + '" style="position:relative;">' +
        '<span class="swap-hint">点击换位</span>' +
        lockedBadge +
        '<div class="swap-seat-header">' +
          '<div class="swap-seat-avatar ' + p.gender + '">' + (p.gender === "male" ? "♂" : "♀") + "</div>" +
          '<div><div class="swap-seat-player">' + esc(p.name) + '</div>' +
          '<div class="swap-seat-role">' + esc(r.name) + "</div></div>" +
        "</div>" +
        (hasConflict ? '<div class="swap-seat-conflicts">' + conflictMini + "</div>" : "") +
      "</div>";
    }).join("");
    container.querySelectorAll(".swap-seat").forEach(function (seat) {
      seat.addEventListener("click", function () {
        var idx = parseInt(seat.dataset.idx);
        if (assignments[idx] && assignments[idx].locked) {
          showToast("该座位已锁定，无法换位", "error");
          return;
        }
        container.querySelectorAll(".swap-seat").forEach(function (s) { s.classList.remove("selected"); });
        seat.classList.add("selected");
        selectedSwapSeat = idx;
        currentRejectReason = null;
        clearRejectReasonSelection();
        renderSwapDetail(idx);
      });
    });
  }

  function clearRejectReasonSelection() {
    $$(".reject-reason-btn").forEach(function (b) { b.classList.remove("active"); });
  }

  function initRejectReasons() {
    $$(".reject-reason-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var reason = btn.dataset.reason;
        currentRejectReason = reason;
        clearRejectReasonSelection();
        btn.classList.add("active");
        if (selectedSwapSeat !== null) {
          renderSwapDetail(selectedSwapSeat);
        }
      });
    });
  }

  function calculateReasonBonus(candidate, targetIdx, rejectReason) {
    if (!rejectReason || rejectReason === "none") return 0;
    var targetAssign = assignments[targetIdx];
    var tp = players.find(function (x) { return x.id === targetAssign.playerId; });
    var tr = roles.find(function (x) { return x.id === targetAssign.roleId; });
    var op = players.find(function (x) { return x.id === assignments[candidate.idx].playerId; });
    var or2 = roles.find(function (x) { return x.id === assignments[candidate.idx].roleId; });
    var bonus = 0;
    var details = [];
    if (rejectReason === "cross") {
      if (op.gender === tr.gender || op.crossGender === "full") {
        bonus += 20;
        details.push("性别匹配/可完全反串");
      } else if (op.crossGender === "light" && tr.screenTime !== "high") {
        bonus += 10;
        details.push("可轻度反串且非重头戏");
      }
      if (tp.gender === or2.gender || tp.crossGender !== "none") {
        bonus += 10;
        details.push("对调后对方也不反感");
      }
    } else if (rejectReason === "emotional") {
      if (op.preference === "emotional" || op.preference === "both") {
        bonus += 15;
        details.push(op.name + "偏好情感线");
      }
      if (tp.preference === or2.lineType || tp.preference === "both") {
        bonus += 10;
        details.push("对调后" + tp.name + "线型匹配");
      }
    } else if (rejectReason === "killer") {
      if (op.preference === "deduction" || op.preference === "both") {
        bonus += 25;
        details.push(op.name + "偏好推理，适合凶手位");
      }
      if (op.crossGender !== "none" && op.gender !== tr.gender) {
        bonus += 5;
        details.push(op.name + "不抗拒反串");
      }
      if (!or2.isKiller) {
        bonus += 15;
        details.push("对调后" + tp.name + "不再拿凶手");
      }
    } else if (rejectReason === "rolefit") {
      if (op.preference === tr.lineType || op.preference === "both") {
        bonus += 18;
        details.push(op.name + "偏好匹配角色线路");
      }
      if (op.gender === tr.gender) {
        bonus += 12;
        details.push(op.name + "性别匹配角色");
      }
    } else if (rejectReason === "trigger") {
      var pTriggers = tp.triggers || [];
      var hasTrigger = false;
      (tr.tags || []).forEach(function (tag) {
        pTriggers.forEach(function (t) {
          if (tag.indexOf(t) >= 0 || t.indexOf(tag) >= 0) hasTrigger = true;
        });
      });
      if (!hasTrigger) {
        bonus += 20;
        details.push(op.name + "与角色无雷点冲突");
      }
    }
    candidate.reasonBonus = bonus;
    candidate.reasonDetails = details;
    return bonus;
  }

  function renderSwapDetail(targetIdx) {
    var detail = $("#swapDetail");
    var title = $("#swapDetailTitle");
    var options = $("#swapOptions");
    detail.style.display = "block";
    var targetAssign = assignments[targetIdx];
    var tp = players.find(function (x) { return x.id === targetAssign.playerId; });
    var tr = roles.find(function (x) { return x.id === targetAssign.roleId; });
    title.textContent = "替换 " + tp.name + "（当前: " + tr.name + "）";
    if (!currentRejectReason) {
      options.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-muted)">请先选择抗拒原因，系统将智能排序替换方案</div>';
      return;
    }
    var swapCandidates = [];
    for (var i = 0; i < assignments.length; i++) {
      if (i === targetIdx) continue;
      if (assignments[i] && assignments[i].locked) continue;
      var otherAssign = assignments[i];
      var op = players.find(function (x) { return x.id === otherAssign.playerId; });
      var or2 = roles.find(function (x) { return x.id === otherAssign.roleId; });
      var newScoreForTarget = scoreAssignment(op, tr);
      var newScoreForOther = scoreAssignment(tp, or2);
      var impacts = [];
      var cpPairs = findCpPairs();
      cpPairs.forEach(function (pair) {
        var targetRoleInCp = pair.roleId1 === tr.id || pair.roleId2 === tr.id;
        var otherRoleInCp = pair.roleId1 === or2.id || pair.roleId2 === or2.id;
        if (targetRoleInCp) {
          var partnerRoleId = pair.roleId1 === tr.id ? pair.roleId2 : pair.roleId1;
          var partnerRole = roles.find(function (x) { return x.id === partnerRoleId; });
          if (partnerRole) {
            var partnerAssign = assignments.find(function (x) { return x.roleId === partnerRoleId; });
            var partnerPlayer = partnerAssign ? players.find(function (x) { return x.id === partnerAssign.playerId; }) : null;
            if (partnerPlayer) {
              var sameGender = op.gender === partnerPlayer.gender;
              impacts.push({
                type: sameGender ? "safe" : "risk",
                icon: "💕",
                title: "CP线: " + tr.name + " ♥ " + partnerRole.name,
                detail: sameGender
                  ? op.name + "与" + partnerPlayer.name + "同性别，CP线体验自然"
                  : op.name + "(" + GENDER_LABEL[op.gender] + ")与" + partnerPlayer.name + "(" + GENDER_LABEL[partnerPlayer.gender] + ")性别不同，CP线需反串"
              });
            }
          }
        }
        if (otherRoleInCp) {
          var partnerRoleId2 = pair.roleId1 === or2.id ? pair.roleId2 : pair.roleId1;
          var partnerRole2 = roles.find(function (x) { return x.id === partnerRoleId2; });
          if (partnerRole2) {
            var partnerAssign2 = assignments.find(function (x) { return x.roleId === partnerRoleId2; });
            var partnerPlayer2 = partnerAssign2 ? players.find(function (x) { return x.id === partnerAssign2.playerId; }) : null;
            if (partnerPlayer2) {
              var sameGender2 = tp.gender === partnerPlayer2.gender;
              impacts.push({
                type: sameGender2 ? "safe" : "risk",
                icon: "💕",
                title: "CP线: " + or2.name + " ♥ " + partnerRole2.name,
                detail: sameGender2
                  ? tp.name + "与" + partnerPlayer2.name + "同性别，CP线体验自然"
                  : tp.name + "(" + GENDER_LABEL[tp.gender] + ")与" + partnerPlayer2.name + "(" + GENDER_LABEL[partnerPlayer2.gender] + ")性别不同，CP线需反串"
              });
            }
          }
        }
      });
      if (tr.isKiller || or2.isKiller) {
        var killerRole = tr.isKiller ? tr : or2;
        var killerPlayer = tr.isKiller ? op : tp;
        var killerGood = killerPlayer.preference === "deduction" || killerPlayer.preference === "both";
        impacts.push({
          type: killerGood ? "safe" : "risk",
          icon: "🔪",
          title: "推凶体验",
          detail: killerGood
            ? killerPlayer.name + "偏好推理，拿凶手位合适"
            : killerPlayer.name + "偏好情感，拿凶手位可能压力大"
        });
      }
      if (tr.hasKeyClue || or2.hasKeyClue) {
        var clueRole = tr.hasKeyClue ? tr : or2;
        var cluePlayer = tr.hasKeyClue ? op : tp;
        var clueGood = cluePlayer.preference === "deduction" || cluePlayer.preference === "both";
        impacts.push({
          type: clueGood ? "safe" : "risk",
          icon: "🔑",
          title: "关键线索位",
          detail: clueGood
            ? cluePlayer.name + "适合把控关键线索"
            : cluePlayer.name + "非推理向，线索位可能发挥受限"
        });
      }
      var totalDelta = (newScoreForTarget.score + newScoreForOther.score) - (targetAssign.score + otherAssign.score);
      var quality = totalDelta >= 5 ? "good" : totalDelta >= -3 ? "ok" : "bad";
      var qualityText = totalDelta >= 5 ? "改善 ↑" : totalDelta >= -3 ? "持平 →" : "恶化 ↓";
      var candidate = {
        idx: i,
        playerName: op.name,
        targetNewScore: newScoreForTarget,
        otherNewScore: newScoreForOther,
        totalDelta: totalDelta,
        quality: quality,
        qualityText: qualityText,
        impacts: impacts,
        reasonBonus: 0,
        reasonDetails: []
      };
      calculateReasonBonus(candidate, targetIdx, currentRejectReason);
      swapCandidates.push(candidate);
    }
    swapCandidates.sort(function (a, b) {
      var aTotal = a.totalDelta + a.reasonBonus;
      var bTotal = b.totalDelta + b.reasonBonus;
      if (bTotal !== aTotal) return bTotal - aTotal;
      return b.reasonBonus - a.reasonBonus;
    });
    if (swapCandidates.length === 0) {
      options.innerHTML = '<div style="text-align:center;padding:24px;color:var(--warning)">没有可对调的人选（其他座位可能已锁定）</div>';
      return;
    }
    options.innerHTML = swapCandidates.map(function (c) {
      var impactHtml = c.impacts.map(function (imp) {
        return '<div class="impact-item ' + imp.type + '">' +
          '<span class="impact-icon">' + imp.icon + "</span>" +
          '<div class="impact-text"><div>' + esc(imp.title) + "</div>" +
          '<div class="impact-detail">' + esc(imp.detail) + "</div></div></div>";
      }).join("");
      if (c.impacts.length === 0) {
        impactHtml = '<div class="impact-item safe"><span class="impact-icon">✅</span><div class="impact-text">无特殊影响，换位安全</div></div>';
      }
      var reasonBadge = "";
      if (c.reasonBonus > 0 && currentRejectReason !== "none") {
        reasonBadge = '<span class="reason-boost-badge">贴合抗拒原因 +' + c.reasonBonus + "</span>";
      }
      var reasonDetailHtml = "";
      if (c.reasonDetails && c.reasonDetails.length > 0) {
        reasonDetailHtml = '<div style="margin-top:8px;padding:8px 12px;background:var(--success-bg);border-radius:6px;color:var(--success);font-size:11px">🎯 ' + c.reasonDetails.map(esc).join("；") + "</div>";
      }
      return '<div class="swap-option" data-idx="' + c.idx + '">' +
        '<div class="swap-option-header">' +
          '<span class="swap-option-player">与 ' + esc(c.playerName) + " 对调" + reasonBadge + '</span>' +
          '<span class="swap-option-quality ' + c.quality + '">' + c.qualityText + " (" + (c.totalDelta >= 0 ? "+" : "") + c.totalDelta + ")</span>" +
        "</div>" +
        reasonDetailHtml +
        '<div class="swap-impact">' + impactHtml + "</div>" +
        '<button class="swap-execute" data-target="' + targetIdx + '" data-other="' + c.idx + '">确认对调</button>' +
      "</div>";
    }).join("");
    options.querySelectorAll(".swap-execute").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var tIdx = parseInt(btn.dataset.target);
        var oIdx = parseInt(btn.dataset.other);
        executeSwap(tIdx, oIdx);
      });
    });
  }

  function recordSwapHistory(idx1, idx2, reason) {
    var a1 = assignments[idx1];
    var a2 = assignments[idx2];
    var p1 = players.find(function (x) { return x.id === a1.playerId; });
    var p2 = players.find(function (x) { return x.id === a2.playerId; });
    var r1 = roles.find(function (x) { return x.id === a1.roleId; });
    var r2 = roles.find(function (x) { return x.id === a2.roleId; });
    var record1 = {
      id: Date.now() + "_1",
      timestamp: Date.now(),
      playerId: p1.id,
      playerName: p1.name,
      oldRoleId: r1.id,
      oldRoleName: r1.name,
      newRoleId: r2.id,
      newRoleName: r2.name,
      swappedWithPlayerId: p2.id,
      swappedWithPlayerName: p2.name,
      reason: reason
    };
    var record2 = {
      id: Date.now() + "_2",
      timestamp: Date.now(),
      playerId: p2.id,
      playerName: p2.name,
      oldRoleId: r2.id,
      oldRoleName: r2.name,
      newRoleId: r1.id,
      newRoleName: r1.name,
      swappedWithPlayerId: p1.id,
      swappedWithPlayerName: p1.name,
      reason: reason
    };
    swapHistory.unshift(record1, record2);
    if (swapHistory.length > 200) swapHistory = swapHistory.slice(0, 200);
  }

  function executeSwap(idx1, idx2) {
    if (assignments[idx1] && assignments[idx1].locked) {
      showToast("座位 " + (idx1 + 1) + " 已锁定，无法换位", "error");
      return;
    }
    if (assignments[idx2] && assignments[idx2].locked) {
      showToast("座位 " + (idx2 + 1) + " 已锁定，无法换位", "error");
      return;
    }
    var reason = currentRejectReason || "none";
    recordSwapHistory(idx1, idx2, reason);
    swapReviewed = false;
    var tmpPlayer = assignments[idx1].playerId;
    assignments[idx1].playerId = assignments[idx2].playerId;
    assignments[idx2].playerId = tmpPlayer;
    var a1 = assignments[idx1];
    var p1 = players.find(function (x) { return x.id === a1.playerId; });
    var r1 = roles.find(function (x) { return x.id === a1.roleId; });
    var res1 = scoreAssignment(p1, r1);
    assignments[idx1].score = res1.score;
    assignments[idx1].conflicts = res1.conflicts;
    var a2 = assignments[idx2];
    var p2 = players.find(function (x) { return x.id === a2.playerId; });
    var r2 = roles.find(function (x) { return x.id === a2.roleId; });
    var res2 = scoreAssignment(p2, r2);
    assignments[idx2].score = res2.score;
    assignments[idx2].conflicts = res2.conflicts;
    selectedSwapSeat = null;
    currentRejectReason = null;
    clearRejectReasonSelection();
    renderAssignments();
    renderSwapSeats();
    $("#swapDetail").style.display = "none";
    saveCurrentSession(false);
    showToast("已完成换位：" + p1.name + " ↔ " + p2.name, "success");
  }

  function initSwap() {
    $("#btnCloseSwapDetail").addEventListener("click", function () {
      $("#swapDetail").style.display = "none";
      selectedSwapSeat = null;
      currentRejectReason = null;
      clearRejectReasonSelection();
      $("#swapSeats").querySelectorAll(".swap-seat").forEach(function (s) { s.classList.remove("selected"); });
    });
    $("#btnBackToAssign").addEventListener("click", function () {
      switchTab("roles");
    });
  }

  function initReset() {
    $("#btnResetAll").addEventListener("click", function () {
      if (!confirm("确定要清空当前车次的所有数据吗？此操作不可撤销。")) return;
      players = [];
      roles = [];
      assignments = [];
      swapHistory = [];
      swapReviewed = true;
      nextPlayerId = 1;
      nextRoleId = 1;
      renderAll();
      saveCurrentSession(false);
      showToast("已清空所有数据", "error");
    });
  }

  function initHistory() {
    var btn = $("#btnMarkReviewed");
    if (!btn) return;
    btn.addEventListener("click", function () {
      if (swapHistory.length === 0) {
        showToast("暂无换位记录", "warning");
        return;
      }
      swapReviewed = true;
      saveCurrentSession(false);
      renderHistoryTab();
      renderDailyOverview();
      showToast("换位记录已标记为已复盘", "success");
    });
  }

  function renderHistoryTab() {
    var total = swapHistory.length / 2;
    var reasonStats = {};
    swapHistory.forEach(function (r) {
      if (!reasonStats[r.reason]) reasonStats[r.reason] = 0;
      reasonStats[r.reason]++;
    });
    Object.keys(reasonStats).forEach(function (k) { reasonStats[k] = Math.round(reasonStats[k] / 2); });
    var statsHtml = '<div class="stat-grid">';
    statsHtml += '<div class="stat-card"><div class="stat-value">' + total + '</div><div class="stat-label">总换位次数</div></div>';
    statsHtml += '<div class="stat-card"><div class="stat-value">' + (reasonStats.cross || 0) + '</div><div class="stat-label">🚫 反串抗拒</div></div>';
    statsHtml += '<div class="stat-card"><div class="stat-value">' + (reasonStats.emotional || 0) + '</div><div class="stat-label">💔 情感线抗拒</div></div>';
    statsHtml += '<div class="stat-card"><div class="stat-value">' + (reasonStats.killer || 0) + '</div><div class="stat-label">🔪 凶手压力</div></div>';
    statsHtml += '<div class="stat-card"><div class="stat-value">' + (reasonStats.rolefit || 0) + '</div><div class="stat-label">😕 角色不贴脸</div></div>';
    statsHtml += '<div class="stat-card"><div class="stat-value">' + (reasonStats.trigger || 0) + '</div><div class="stat-label">⚡ 踩雷点</div></div>';
    statsHtml += '</div>';
    $("#historyStats").innerHTML = statsHtml;
    renderHistoryList(currentHistoryFilter);
  }

  function renderHistoryList(filter) {
    var container = $("#historyList");
    var empty = $("#historyEmpty");
    var records = swapHistory.slice();
    if (filter && filter !== "all") {
      records = records.filter(function (r) { return r.reason === filter; });
    }
    if (records.length === 0) {
      container.innerHTML = "";
      empty.style.display = "flex";
      return;
    }
    empty.style.display = "none";
    var processedPairs = {};
    var html = "";
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (processedPairs[r.id]) continue;
      var pairId = r.id.replace(/_[12]$/, "");
      var pairKey = pairId + "_" + r.playerId + "_" + r.swappedWithPlayerId;
      var reverseKey = pairId + "_" + r.swappedWithPlayerId + "_" + r.playerId;
      if (processedPairs[reverseKey]) continue;
      processedPairs[pairKey] = true;
      var d = new Date(r.timestamp);
      var timeStr = d.getHours().toString().padStart(2, "0") + ":" + d.getMinutes().toString().padStart(2, "0") + ":" + d.getSeconds().toString().padStart(2, "0");
      var reasonIcon = REJECT_ICON[r.reason] || "❓";
      var reasonText = REJECT_REASON_LABEL[r.reason] || "其他";
      html += '<div class="history-card">' +
        '<div class="history-header">' +
          '<span class="history-time">' + timeStr + '</span>' +
          '<span class="history-reason-badge">' + reasonIcon + " " + reasonText + '</span>' +
        '</div>' +
        '<div class="history-swap-flow">' +
          '<div class="history-player-box">' +
            '<div class="history-player-name">' + esc(r.playerName) + '</div>' +
            '<div class="history-role-change">' +
              '<span class="history-role old">' + esc(r.oldRoleName) + '</span>' +
              '<span class="history-arrow">→</span>' +
              '<span class="history-role new">' + esc(r.newRoleName) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="history-swap-icon">⇄</div>' +
          '<div class="history-player-box">' +
            '<div class="history-player-name">' + esc(r.swappedWithPlayerName) + '</div>' +
            '<div class="history-role-change">' +
              '<span class="history-role old">' + esc(r.newRoleName) + '</span>' +
              '<span class="history-arrow">→</span>' +
              '<span class="history-role new">' + esc(r.oldRoleName) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    if (html === "") {
      container.innerHTML = "";
      empty.style.display = "flex";
    } else {
      container.innerHTML = html;
    }
  }

  function renderAll() {
    renderPlayers();
    renderRoles();
    updateCpSelect();
    updateAssignSection();
    renderAssignments();
    updateQuickCopyButtons();
    renderDailyOverview();
    if (currentTab === "swap") renderSwapTab();
    if (currentTab === "history") renderHistoryTab();
  }

  function init() {
    $("#sessionDate").value = getTodayDateStr();
    $("#sessionSlot").value = getDefaultSlot();
    initSessionManager();
    initNav();
    initPlayerForm();
    initRoleForm();
    initFilter();
    initAutoAssign();
    initRejectReasons();
    initSwap();
    initReset();
    initHistory();
    initPlayerAutocomplete();
    initExport();
    currentSessionId = null;
    var sessions = getAllSessions();
    if (sessions.length > 0) {
      sessions.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
      loadSession(sessions[0].id);
    } else {
      createNewSession();
    }
    renderAll();
    setSaveIndicator("saved");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
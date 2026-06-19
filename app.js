(function () {
  var players = [];
  var roles = [];
  var assignments = [];
  var nextPlayerId = 1;
  var nextRoleId = 1;
  var selectedSwapSeat = null;
  var swapModeActive = false;
  var swapModeSourceIdx = null;
  var currentRejectReason = null;
  var currentSessionId = null;
  var currentTab = "players";

  var STORAGE_KEY = "juben_sha_sessions_v1";
  var GENDER_LABEL = { male: "男", female: "女" };
  var CROSS_LABEL = { none: "不可反串", light: "轻度反串", full: "可反串" };
  var PREF_LABEL = { emotional: "情感线", deduction: "推理线", both: "皆可" };
  var SCREEN_LABEL = { high: "重头戏", mid: "中等", low: "轻量" };
  var LINE_LABEL = { emotional: "情感线", deduction: "推理线", both: "综合线" };
  var REJECT_REASON_LABEL = { cross: "反串抗拒", emotional: "情感线抗拒", killer: "凶手压力", none: "其他原因" };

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

  function getAllSessions() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function saveAllSessions(sessions) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch (e) {
      showToast("保存失败：" + e.message, "error");
    }
  }

  function getCurrentSessionData() {
    return {
      id: currentSessionId,
      name: $("#sessionName").value.trim() || "未命名车次",
      players: players,
      roles: roles,
      assignments: assignments,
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
    if (showMsg !== false) showToast("已保存：" + data.name, "success");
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
    nextPlayerId = session.nextPlayerId || 1;
    nextRoleId = session.nextRoleId || 1;
    currentSessionId = session.id;
    $("#sessionName").value = session.name || "";
    $("#sessionSelect").value = session.id;
    swapModeActive = false;
    swapModeSourceIdx = null;
    selectedSwapSeat = null;
    currentRejectReason = null;
    renderAll();
    showToast("已载入：" + session.name, "success");
  }

  function renderSessionList() {
    var sessions = getAllSessions();
    var sel = $("#sessionSelect");
    sel.innerHTML = '<option value="">选择车次…</option>';
    sessions.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    sessions.forEach(function (s) {
      var opt = document.createElement("option");
      opt.value = s.id;
      var date = new Date(s.updatedAt);
      var timeStr = (date.getMonth() + 1) + "/" + date.getDate() + " " +
        String(date.getHours()).padStart(2, "0") + ":" +
        String(date.getMinutes()).padStart(2, "0");
      opt.textContent = s.name + " (" + (s.players ? s.players.length : 0) + "人) · " + timeStr;
      sel.appendChild(opt);
    });
    if (currentSessionId) {
      sel.value = currentSessionId;
    }
    var hasSessions = sessions.length > 0;
    $("#btnDeleteSession").disabled = !currentSessionId;
  }

  function createNewSession() {
    saveCurrentSession(false);
    players = [];
    roles = [];
    assignments = [];
    nextPlayerId = 1;
    nextRoleId = 1;
    currentSessionId = generateId();
    swapModeActive = false;
    swapModeSourceIdx = null;
    selectedSwapSeat = null;
    currentRejectReason = null;
    $("#sessionName").value = "";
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
    nextPlayerId = 1;
    nextRoleId = 1;
    currentSessionId = null;
    swapModeActive = false;
    swapModeSourceIdx = null;
    selectedSwapSeat = null;
    currentRejectReason = null;
    $("#sessionName").value = "";
    renderAll();
    showToast("已删除：" + name, "error");
  }

  function initSessionManager() {
    $("#sessionSelect").addEventListener("change", function () {
      var val = this.value;
      if (val) {
        loadSession(val);
      }
    });
    $("#btnNewSession").addEventListener("click", createNewSession);
    $("#btnDeleteSession").addEventListener("click", deleteCurrentSession);
    $("#btnSaveSession").addEventListener("click", function () { saveCurrentSession(true); });
    $("#sessionName").addEventListener("change", function () {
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
      assignments = [];
      $("#playerForm").reset();
      renderPlayers();
      updateAssignSection();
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
          '<button class="btn-remove" data-id="' + p.id + '" title="移除">✕</button>' +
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
        if (p) showToast("已移除 " + p.name, "error");
      });
    });
  }

  function initFilter() {
    $$(".filter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".filter-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        renderPlayers(btn.dataset.filter);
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
    if (assignments.length > 0) {
      btnAuto.style.display = "none";
      btnReAuto.style.display = "inline-block";
    } else {
      btnAuto.style.display = "inline-block";
      btnReAuto.style.display = "none";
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
    var perm = [];
    var bestPerm = null;
    var bestScore = -Infinity;
    for (var i = 0; i < n; i++) perm.push(i);
    function calcTotalScore(p) {
      var total = 0;
      for (var i = 0; i < n; i++) {
        total += scoreAssignment(players[p[i]], roles[i]).score;
      }
      return total;
    }
    function permute(arr, l) {
      if (l === arr.length - 1) {
        var s = calcTotalScore(arr);
        if (s > bestScore) { bestScore = s; bestPerm = arr.slice(); }
        return;
      }
      for (var i = l; i < arr.length; i++) {
        var tmp = arr[l]; arr[l] = arr[i]; arr[i] = tmp;
        permute(arr, l + 1);
        tmp = arr[l]; arr[l] = arr[i]; arr[i] = tmp;
      }
    }
    if (n <= 8) {
      permute(perm, 0);
    } else {
      bestPerm = perm.slice();
      var used = {};
      for (var ri = 0; ri < n; ri++) {
        var bestPi = -1;
        var bestPs = -Infinity;
        for (var pi = 0; pi < n; pi++) {
          if (used[pi]) continue;
          var sc = scoreAssignment(players[pi], roles[ri]).score;
          if (sc > bestPs) { bestPs = sc; bestPi = pi; }
        }
        bestPerm[ri] = bestPi;
        used[bestPi] = true;
      }
    }
    var result = [];
    for (var ri2 = 0; ri2 < n; ri2++) {
      var pi2 = bestPerm[ri2];
      var res = scoreAssignment(players[pi2], roles[ri2]);
      result.push({ playerId: players[pi2].id, roleId: roles[ri2].id, score: res.score, conflicts: res.conflicts });
    }
    return result;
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
      var upDisabled = idx === 0 ? "disabled" : "";
      var downDisabled = idx === assignments.length - 1 ? "disabled" : "";
      var swapBtnActive = swapModeActive ? "active" : "";
      return '<div class="assign-card ' + cardClass + '" data-idx="' + idx + '">' +
        '<div class="assign-seat-num">座位 ' + (idx + 1) + "</div>" +
        '<button class="swap-toggle-btn ' + swapBtnActive + '" title="选择对调座位" data-idx="' + idx + '">↔️</button>' +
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
        var idx = parseInt(btn.dataset.idx);
        toggleSwapMode(idx);
      });
    });
    $("#assignResult").querySelectorAll(".assign-card").forEach(function (card) {
      card.addEventListener("click", function (e) {
        if (!swapModeActive) return;
        e.stopPropagation();
        var idx = parseInt(card.dataset.idx);
        if (swapModeSourceIdx !== null && idx !== swapModeSourceIdx) {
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
      showToast("请点击另一个座位完成对调", "success");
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
          assignments[i] = assignments[i + 1];
        }
      } else {
        for (var j = fromIdx; j > toIdx; j--) {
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
      if (!confirm("重新排位将覆盖当前手动调整的结果，确定继续？")) return;
      runAutoAssign();
    });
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
    showToast("排位完成！共 " + assignments.length + " 个座位", "success");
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
      return '<div class="swap-seat" data-idx="' + idx + '">' +
        '<span class="swap-hint">点击换位</span>' +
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
        container.querySelectorAll(".swap-seat").forEach(function (s) { s.classList.remove("selected"); });
        seat.classList.add("selected");
        var idx = parseInt(seat.dataset.idx);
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

  function executeSwap(idx1, idx2) {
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
    $("#swapDetail").style.display = "none";
    renderSwapSeats();
    renderAssignments();
    showToast("换位成功！", "success");
  }

  function initSwap() {
    $("#btnCloseSwap").addEventListener("click", function () {
      $("#swapDetail").style.display = "none";
      selectedSwapSeat = null;
      currentRejectReason = null;
      clearRejectReasonSelection();
      $$(".swap-seat").forEach(function (s) { s.classList.remove("selected"); });
    });
    $("#btnBackToAssign").addEventListener("click", function () {
      switchTab("roles");
    });
  }

  function initReset() {
    $("#btnReset").addEventListener("click", function () {
      if (!confirm("确定要清空当前车次的全部数据吗？")) return;
      players = [];
      roles = [];
      assignments = [];
      nextPlayerId = 1;
      nextRoleId = 1;
      swapModeActive = false;
      swapModeSourceIdx = null;
      selectedSwapSeat = null;
      currentRejectReason = null;
      renderAll();
      showToast("已清空当前车次数据", "error");
    });
  }

  function renderAll() {
    renderPlayers();
    renderRoles();
    updateCpSelect();
    renderAssignments();
    updateAssignSection();
    renderSessionList();
    if (currentTab === "swap") {
      renderSwapTab();
    }
  }

  function init() {
    initSessionManager();
    initNav();
    initPlayerForm();
    initFilter();
    initRoleForm();
    initAutoAssign();
    initSwap();
    initRejectReasons();
    initReset();
    renderSessionList();
    var sessions = getAllSessions();
    if (sessions.length > 0) {
      sessions.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
      loadSession(sessions[0].id);
    } else {
      renderAll();
    }
    var autoSaveTimer = null;
    var scheduleAutoSave = function () {
      if (autoSaveTimer) clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(function () {
        if (currentSessionId && (players.length > 0 || roles.length > 0)) {
          saveCurrentSession(false);
        }
      }, 3000);
    };
    var origRenderPlayers = renderPlayers;
    window.renderPlayers = function (filter) {
      origRenderPlayers(filter);
      scheduleAutoSave();
    };
    var origRenderRoles = renderRoles;
    window.renderRoles = function () {
      origRenderRoles();
      scheduleAutoSave();
    };
    var origRenderAssignments = renderAssignments;
    window.renderAssignments = function () {
      origRenderAssignments();
      scheduleAutoSave();
    };
  }

  document.addEventListener("DOMContentLoaded", init);
})();

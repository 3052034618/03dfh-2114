(function () {
  var players = [];
  var roles = [];
  var assignments = [];
  var nextPlayerId = 1;
  var nextRoleId = 1;
  var selectedSwapSeat = null;

  var GENDER_LABEL = { male: "男", female: "女" };
  var CROSS_LABEL = { none: "不可反串", light: "轻度反串", full: "可反串" };
  var PREF_LABEL = { emotional: "情感线", deduction: "推理线", both: "皆可" };
  var SCREEN_LABEL = { high: "重头戏", mid: "中等", low: "轻量" };
  var LINE_LABEL = { emotional: "情感线", deduction: "推理线", both: "综合线" };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return document.querySelectorAll(sel); }

  function showToast(msg, type) {
    var t = $("#toast");
    t.textContent = msg;
    t.className = "toast " + (type || "") + " show";
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.className = "toast"; }, 2400);
  }

  function initNav() {
    $$(".nav-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".nav-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        $$(".tab-panel").forEach(function (p) { p.classList.remove("active"); });
        $("#" + btn.dataset.tab).classList.add("active");
        if (btn.dataset.tab === "swap") renderSwapTab();
      });
    });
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
      btn.addEventListener("click", function () {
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
      btn.addEventListener("click", function () {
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
      return '<div class="assign-card ' + cardClass + '">' +
        '<div class="assign-seat-num">座位 ' + (idx + 1) + "</div>" +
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
      if (players.length !== roles.length) {
        showToast("玩家数(" + players.length + ")与角色数(" + roles.length + ")不一致", "error");
        return;
      }
      if (players.length === 0) {
        showToast("请先添加玩家和角色", "error");
        return;
      }
      assignments = findBestAssignment();
      renderAssignments();
      showToast("排位完成！共 " + assignments.length + " 个座位", "success");
    });
  }

  function renderSwapTab() {
    var noAssign = $("#swapNoAssign");
    var content = $("#swapContent");
    selectedSwapSeat = null;
    $("#swapDetail").style.display = "none";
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
        renderSwapDetail(idx);
      });
    });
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
      swapCandidates.push({
        idx: i,
        playerName: op.name,
        targetNewScore: newScoreForTarget,
        otherNewScore: newScoreForOther,
        totalDelta: totalDelta,
        quality: quality,
        qualityText: qualityText,
        impacts: impacts
      });
    }
    swapCandidates.sort(function (a, b) { return b.totalDelta - a.totalDelta; });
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
      return '<div class="swap-option" data-idx="' + c.idx + '">' +
        '<div class="swap-option-header">' +
          '<span class="swap-option-player">与 ' + esc(c.playerName) + " 对调</span>" +
          '<span class="swap-option-quality ' + c.quality + '">' + c.qualityText + " (" + (c.totalDelta >= 0 ? "+" : "") + c.totalDelta + ")</span>" +
        "</div>" +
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
    $("#swapDetail").style.display = "none";
    renderSwapSeats();
    renderAssignments();
    showToast("换位成功！", "success");
  }

  function initSwap() {
    $("#btnCloseSwap").addEventListener("click", function () {
      $("#swapDetail").style.display = "none";
      selectedSwapSeat = null;
      $$(".swap-seat").forEach(function (s) { s.classList.remove("selected"); });
    });
    $("#btnBackToAssign").addEventListener("click", function () {
      $$(".nav-btn").forEach(function (b) { b.classList.remove("active"); });
      $$(".nav-btn")[1].classList.add("active");
      $$(".tab-panel").forEach(function (p) { p.classList.remove("active"); });
      $("#tab-roles").classList.add("active");
    });
  }

  function initReset() {
    $("#btnReset").addEventListener("click", function () {
      if (!confirm("确定要重置全部数据吗？")) return;
      players = [];
      roles = [];
      assignments = [];
      nextPlayerId = 1;
      nextRoleId = 1;
      renderPlayers();
      renderRoles();
      renderAssignments();
      updateAssignSection();
      renderSwapTab();
      showToast("已重置全部数据", "error");
    });
  }

  function esc(s) {
    var d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function init() {
    initNav();
    initPlayerForm();
    initFilter();
    initRoleForm();
    initAutoAssign();
    initSwap();
    initReset();
    renderPlayers();
    renderRoles();
    updateAssignSection();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

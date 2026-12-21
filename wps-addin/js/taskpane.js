/* LWLabel WPS 表格加载项 —— 任务窗格逻辑 */
(function () {
    "use strict"

    var STORE_KEY = "lwlabel_wps_v1"
    var PENDING_KEY = "lwlabel_pending_action"

    var Core = window.LwCore
    var Sheet = window.WpsSheet
    var Bridge = window.LwBridge
    var $ = function (id) { return document.getElementById(id) }

    var state = {
        connected: false,
        health: null,
        printers: [],
        templates: [],
        templatePath: "",
        raw: null,            // 选区读取结果 { matrix, sheetName, address }
        table: { columns: [], rows: [], skipped: 0 },
        bindings: {},         // 变量 id -> 表格列名
        busy: false
    }

    /* ---------------- 本地记忆（按模板记住字段对应与上次选择） ---------------- */
    var store = loadStore()

    function loadStore() {
        var fallback = { baseUrl: "", last: {}, bindings: {} }
        try {
            var raw = localStorage.getItem(STORE_KEY)
            if (!raw) return fallback
            var o = JSON.parse(raw)
            return {
                baseUrl: typeof o.baseUrl === "string" ? o.baseUrl : "",
                last: o.last && typeof o.last === "object" ? o.last : {},
                bindings: o.bindings && typeof o.bindings === "object" ? o.bindings : {}
            }
        } catch (e) {
            return fallback
        }
    }

    function saveStore() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(store)) } catch (e) {}
    }

    /* ---------------- 小工具 ---------------- */
    function currentTemplate() {
        for (var i = 0; i < state.templates.length; i++) {
            if (state.templates[i].path === state.templatePath) return state.templates[i]
        }
        return null
    }

    function selectedPrinter() {
        var id = $("selPrinter").value
        for (var i = 0; i < state.printers.length; i++) {
            if (state.printers[i].id === id) return state.printers[i]
        }
        return null
    }

    function boundCount() {
        var n = 0
        for (var k in state.bindings) {
            if (Object.prototype.hasOwnProperty.call(state.bindings, k) && state.bindings[k]) n += 1
        }
        return n
    }

    function setBadge(connected, text) {
        var badge = $("connBadge")
        badge.textContent = text
        badge.className = "badge " + (connected ? "ok" : "off")
    }

    function showHint(el, text, isError) {
        if (!text) {
            el.className = "hint hidden"
            el.textContent = ""
            return
        }
        el.className = "hint" + (isError ? " error" : "")
        el.textContent = text
    }

    function showResult(kind, text) {
        var box = $("resultBox")
        if (!text) {
            box.className = "result hidden"
            box.textContent = ""
            return
        }
        box.className = "result " + kind
        box.textContent = text
    }

    function option(value, label) {
        var opt = document.createElement("option")
        opt.value = value
        opt.textContent = label
        return opt
    }

    /* ---------------- 数据选区 ---------------- */
    function readSelectionFromHost() {
        var res = Sheet.readSelection()
        if (!res || !res.ok) {
            state.raw = null
            state.table = { columns: [], rows: [], skipped: 0 }
            $("selInfo").textContent = (res && res.error) || "读取选区失败"
            renderColumns()
            recomputeBindings()
            return
        }
        state.raw = { matrix: res.matrix, sheetName: res.sheetName, address: res.address }
        applyTable()
    }

    function applyTable() {
        if (!state.raw) return
        state.table = Core.normalizeTable(state.raw.matrix, $("chkHeader").checked)
        renderColumns()
        recomputeBindings()
    }

    function renderColumns() {
        var box = $("colChips")
        box.innerHTML = ""
        var table = state.table
        if (state.raw) {
            var where = (state.raw.sheetName || "当前工作表") + (state.raw.address ? "!" + state.raw.address : "")
            var text = where + " · " + table.columns.length + " 列 · " + table.rows.length + " 行数据"
            if (table.skipped > 0) text += "（跳过 " + table.skipped + " 个空行）"
            $("selInfo").textContent = text
        }
        for (var i = 0; i < table.columns.length; i++) {
            var chip = document.createElement("span")
            chip.className = "chip"
            chip.textContent = table.columns[i]
            chip.title = table.columns[i]
            box.appendChild(chip)
        }
        if (table.columns.length === 0 && state.raw) {
            $("colChips").innerHTML = ""
            var empty = document.createElement("span")
            empty.className = "muted"
            empty.textContent = "选区为空"
            box.appendChild(empty)
        }
        updatePrintButton()
    }

    /* ---------------- 模板 ---------------- */
    function loadTemplates() {
        return Bridge.templates().then(function (data) {
            if (!data || !data.ok) {
                state.templates = []
                showHint($("tplHint"), Core.explainError(data), true)
                renderTemplates()
                return
            }
            showHint($("tplHint"), "", false)
            state.templates = data.templates || []
            renderTemplates()
        }).catch(function () {
            state.templates = []
            showHint($("tplHint"), "读取模板列表失败：无法连接 LWLabel", true)
            renderTemplates()
        })
    }

    function renderTemplates() {
        var sel = $("selTemplate")
        sel.innerHTML = ""
        if (state.templates.length === 0) {
            sel.appendChild(option("", "（没有可用模板）"))
            sel.disabled = true
            state.templatePath = ""
            renderTemplateInfo()
            recomputeBindings()
            return
        }
        sel.disabled = false
        // 按目录分组
        var groups = {}
        var order = []
        for (var i = 0; i < state.templates.length; i++) {
            var tpl = state.templates[i]
            var label = tpl.folder === "/" ? "根目录" : tpl.folder.replace(/^\//, "")
            if (!groups[label]) { groups[label] = []; order.push(label) }
            groups[label].push(tpl)
        }
        for (var g = 0; g < order.length; g++) {
            var og = document.createElement("optgroup")
            og.label = order[g]
            var list = groups[order[g]]
            for (var j = 0; j < list.length; j++) {
                var t = list[j]
                var suffix = t.error ? "（无效文件）" : (t.variables && t.variables.length > 0 ? "（" + t.variables.length + " 变量）" : "（无变量）")
                var opt = option(t.path, t.name + " " + suffix)
                opt.title = t.path
                og.appendChild(opt)
            }
            sel.appendChild(og)
        }
        // 恢复上次选中的模板；不存在则选第一个有效模板
        var wanted = state.templatePath || store.last.templatePath || ""
        var found = false
        for (var k = 0; k < state.templates.length; k++) {
            if (state.templates[k].path === wanted) { found = true; break }
        }
        if (!found) {
            wanted = ""
            for (var m = 0; m < state.templates.length; m++) {
                if (!state.templates[m].error) { wanted = state.templates[m].path; break }
            }
            if (!wanted) wanted = state.templates[0].path
        }
        state.templatePath = wanted
        sel.value = wanted
        renderTemplateInfo()
        recomputeBindings()
    }

    function renderTemplateInfo() {
        var info = $("tplInfo")
        var tpl = currentTemplate()
        if (!tpl) {
            info.textContent = "请选择模板"
            return
        }
        if (tpl.error) {
            info.textContent = "该文件不是有效的 LWLabel 模板，请重新选择"
            return
        }
        var parts = []
        if (tpl.widthMm && tpl.heightMm) parts.push(tpl.widthMm + "×" + tpl.heightMm + " mm")
        if (tpl.dpi) parts.push(Math.round(tpl.dpi) + " dpi")
        if (tpl.variables.length > 0) parts.push(tpl.variables.length + " 个变量")
        else parts.push("无变量（直接打印模板默认内容）")
        info.textContent = parts.join(" · ")
    }

    /* ---------------- 字段对应 ---------------- */
    function recomputeBindings() {
        var tpl = currentTemplate()
        var table = state.table
        if (!tpl || tpl.error) {
            state.bindings = {}
            $("mapBox").textContent = tpl && tpl.error ? "模板无效，无法对应字段" : "选择模板后自动匹配同名表格列"
            updatePrintButton()
            return
        }
        if (tpl.variables.length === 0) {
            state.bindings = {}
            $("mapBox").textContent = "该模板没有变量，将按模板默认内容打印"
            updatePrintButton()
            return
        }
        var saved = store.bindings[tpl.path] || {}
        var result = Core.autoBindings(tpl.variables, table.columns, saved)
        state.bindings = result.bindings
        renderMapping()
    }

    function renderMapping() {
        var box = $("mapBox")
        box.innerHTML = ""
        var tpl = currentTemplate()
        if (!tpl || tpl.error || tpl.variables.length === 0) return
        var columns = state.table.columns
        for (var i = 0; i < tpl.variables.length; i++) {
            var v = tpl.variables[i]
            var row = document.createElement("div")
            row.className = "map-row"

            var name = document.createElement("div")
            name.className = "var-name"
            name.textContent = v.name
            name.title = v.name

            var arrow = document.createElement("div")
            arrow.className = "arrow"
            arrow.textContent = "→"

            var sel = document.createElement("select")
            var def = v.defaultValue ? String(v.defaultValue) : ""
            var noneLabel = def ? "不绑定（默认：" + (def.length > 14 ? def.slice(0, 14) + "…" : def) + "）" : "不绑定（用默认值）"
            sel.appendChild(option("", noneLabel))
            for (var c = 0; c < columns.length; c++) {
                sel.appendChild(option(columns[c], columns[c]))
            }
            sel.value = state.bindings[v.id] || ""
            sel.className = sel.value ? "" : "unmapped"
            sel.disabled = columns.length === 0
            sel.setAttribute("data-var", v.id)
            sel.onchange = function () {
                var varId = this.getAttribute("data-var")
                if (this.value) state.bindings[varId] = this.value
                else delete state.bindings[varId]
                this.className = this.value ? "" : "unmapped"
                updatePrintButton()
            }

            row.appendChild(name)
            row.appendChild(arrow)
            row.appendChild(sel)
            box.appendChild(row)
        }
        if (columns.length === 0) {
            var tip = document.createElement("div")
            tip.className = "muted"
            tip.style.marginTop = "4px"
            tip.textContent = "当前选区没有读取到列，请先在表格中选中包含表头的区域"
            box.appendChild(tip)
        }
        updatePrintButton()
    }

    /* ---------------- 打印机 ---------------- */
    function loadPrinters() {
        return Bridge.printers().then(function (data) {
            if (!data || !data.ok) {
                state.printers = []
                renderPrinters()
                return
            }
            state.printers = data.printers || []
            renderPrinters()
        }).catch(function () {
            state.printers = []
            renderPrinters()
        })
    }

    function renderPrinters() {
        var sel = $("selPrinter")
        sel.innerHTML = ""
        if (state.printers.length === 0) {
            sel.appendChild(option("", "（未发现打印机）"))
            sel.disabled = true
            updatePrintButton()
            return
        }
        sel.disabled = false
        for (var i = 0; i < state.printers.length; i++) {
            var p = state.printers[i]
            sel.appendChild(option(p.id, p.name + (p.port ? " · " + p.port : "")))
        }
        var wanted = store.last.printer || ""
        var found = false
        for (var j = 0; j < state.printers.length; j++) {
            if (state.printers[j].id === wanted) { found = true; break }
        }
        sel.value = found ? wanted : state.printers[0].id
        updatePrintButton()
    }

    /* ---------------- 按钮状态与打印 ---------------- */
    function updatePrintButton() {
        var btn = $("btnPrint")
        var tpl = currentTemplate()
        var rows = state.table.rows.length
        var copies = Core.clampCopies($("inpCopies").value)
        // 无变量的模板（固定内容）不需要字段对应，可直接打印
        var needsBinding = !!tpl && tpl.variables.length > 0
        var ready = state.connected && !state.busy && !!tpl && !tpl.error && rows > 0 && (!needsBinding || boundCount() > 0) && !!$("selPrinter").value
        btn.disabled = !ready
        if (state.busy) {
            btn.textContent = "正在发送到 LWLabel…"
        } else if (ready) {
            btn.textContent = "打印标签（" + rows + " 行 × " + copies + " 份 = " + Core.labelsPlanned(rows, copies) + " 张）"
        } else {
            btn.textContent = "打印标签"
        }
    }

    function rememberBindingsByVarName(tpl) {
        if (!tpl) return
        var byName = {}
        for (var i = 0; i < tpl.variables.length; i++) {
            var v = tpl.variables[i]
            if (state.bindings[v.id]) byName[v.name] = state.bindings[v.id]
        }
        store.bindings[tpl.path] = byName
    }

    function onPrintClick() {
        if (state.busy) return
        var tpl = currentTemplate()
        var printer = selectedPrinter()
        if (!state.connected || !tpl || tpl.error || !printer) {
            showResult("err", "当前条件不满足，无法打印")
            return
        }
        if (state.table.rows.length === 0) {
            showResult("err", "当前选区没有可打印的数据行")
            return
        }
        if (tpl.variables.length > 0 && boundCount() === 0) {
            showResult("err", "请先在「字段对应」里把至少一个模板变量对应到表格列")
            return
        }
        var payload = Core.buildPrintPayload({
            template: state.templatePath,
            printer: printer.id,
            copies: $("inpCopies").value,
            columns: state.table.columns,
            rows: state.table.rows,
            bindings: state.bindings,
            sheetName: state.raw ? state.raw.sheetName : "",
            address: state.raw ? state.raw.address : ""
        })
        store.last.templatePath = state.templatePath
        store.last.printer = printer.id
        store.last.copies = payload.copies
        rememberBindingsByVarName(tpl)
        saveStore()

        state.busy = true
        updatePrintButton()
        showResult("info", "正在发送到 LWLabel…（" + payload.rows.length + " 行 × " + payload.copies + " 份）")
        Bridge.print(payload).then(function (data) {
            if (data && data.ok) {
                showResult("ok", "已发送 " + data.sent + " 行 × " + data.copies + " 份，共 " + data.labels + " 张 → " + printer.name +
                    "（" + Core.channelLabel(data.channel) + "）")
            } else {
                showResult("err", Core.explainError(data))
            }
        }).catch(function (err) {
            var m = err && err.message
            if (m === "CONNECT") {
                showResult("err", "无法连接本机 LWLabel：请确认已启动 LWLabel 桌面端（" + Bridge.getBase() + "）")
            } else if (m === "TIMEOUT") {
                showResult("err", "等待 LWLabel 响应超时：请查看 LWLabel 的打印队列状态后重试")
            } else {
                showResult("err", "打印请求失败：" + (m || err))
            }
        }).then(function () {
            state.busy = false
            updatePrintButton()
        })
    }

    /* ---------------- 连接 ---------------- */
    function connect() {
        return Bridge.health().then(function (h) {
            if (!h || !h.ok) throw new Error("bad health")
            state.connected = true
            state.health = h
            setBadge(true, "已连接 · v" + h.version)
            showHint($("connHint"), "", false)
            return Promise.all([loadTemplates(), loadPrinters()])
        }).catch(function () {
            state.connected = false
            state.health = null
            setBadge(false, "未连接")
            showHint($("connHint"), "未连接到本机 LWLabel：请先启动 LWLabel 桌面端（" + Bridge.getBase() + "），再点「刷新选区」。", false)
            state.templates = []
            state.printers = []
            renderTemplates()
            renderPrinters()
        })
    }

    function refreshAll() {
        readSelectionFromHost()
        return connect()
    }

    /* ---------------- 功能区按钮联动（刷新选区） ---------------- */
    function takePendingAction() {
        try {
            var a = window.Application
            if (!a || !a.PluginStorage) return ""
            var v = a.PluginStorage.getItem(PENDING_KEY)
            if (v) {
                a.PluginStorage.setItem(PENDING_KEY, "")
                return String(v)
            }
        } catch (e) {}
        return ""
    }

    function init() {
        if (store.baseUrl) Bridge.setBase(store.baseUrl)
        $("btnRefreshSel").onclick = function () { if (!state.busy) refreshAll() }
        $("btnReloadTpl").onclick = function () { if (!state.busy) connect() }
        $("btnReloadPrinter").onclick = function () { if (!state.busy) loadPrinters() }
        $("chkHeader").onchange = function () {
            applyTable()
        }
        $("inpCopies").oninput = function () { updatePrintButton() }
        $("inpCopies").onchange = function () {
            this.value = Core.clampCopies(this.value)
            store.last.copies = Number(this.value)
            saveStore()
            updatePrintButton()
        }
        $("selTemplate").onchange = function () {
            state.templatePath = this.value
            renderTemplateInfo()
            recomputeBindings()
        }
        $("selPrinter").onchange = function () {
            store.last.printer = this.value
            saveStore()
            updatePrintButton()
        }
        $("btnPrint").onclick = onPrintClick
        if (store.last.copies) $("inpCopies").value = Core.clampCopies(store.last.copies)

        refreshAll()
        setInterval(function () {
            var act = takePendingAction()
            if (act === "refresh" && !state.busy) refreshAll()
        }, 500)
    }

    init()
})()
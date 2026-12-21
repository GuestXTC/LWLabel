// LWLabel WPS 加载项纯逻辑：选区矩阵归一化、变量↔列自动对应、打印请求体
// 浏览器里挂到 window.LwCore，Node 单测里走 module.exports
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory()
    else root.LwCore = factory()
})(typeof self !== "undefined" ? self : this, function () {
    "use strict"

    function isArray(v) {
        return Object.prototype.toString.call(v) === "[object Array]"
    }

    function cellText(v) {
        if (v === null || v === undefined) return ""
        if (typeof v === "string") return v
        if (typeof v === "number") return isFinite(v) ? String(v) : ""
        if (typeof v === "boolean") return v ? "TRUE" : "FALSE"
        if (Object.prototype.toString.call(v) === "[object Date]") return v.toISOString()
        return String(v)
    }

    /**
     * 把选区矩阵转成 { columns, rows, skipped }：
     * - hasHeader 时第一行作列名（去掉首尾空白、空白列名补「列N」、重名追加 _2）
     * - 数据行按列数补齐/截断，全部单元格为空的行跳过并计入 skipped
     */
    function normalizeTable(matrix, hasHeader) {
        var rows = []
        var input = matrix || []
        for (var i = 0; i < input.length; i++) {
            rows.push(isArray(input[i]) ? input[i].slice() : [input[i]])
        }
        var width = 0
        for (var w = 0; w < rows.length; w++) if (rows[w].length > width) width = rows[w].length
        if (width === 0) return { columns: [], rows: [], skipped: 0 }
        var headerRow = hasHeader ? (rows.shift() || []) : []
        var used = Object.create(null)
        var columns = []
        for (var c = 0; c < width; c++) {
            var base = hasHeader ? cellText(headerRow[c]).replace(/\s+/g, " ").trim() : ""
            if (!base) base = "列" + (c + 1)
            var name = base
            var n = 2
            while (used[name]) {
                name = base + "_" + n
                n += 1
            }
            used[name] = true
            columns.push(name)
        }
        var data = []
        var skipped = 0
        for (var r = 0; r < rows.length; r++) {
            var cells = []
            var blank = true
            for (var c2 = 0; c2 < width; c2++) {
                var text = cellText(rows[r][c2])
                if (text.trim() !== "") blank = false
                cells.push(text)
            }
            if (blank) {
                skipped += 1
                continue
            }
            data.push(cells)
        }
        return { columns: columns, rows: data, skipped: skipped }
    }

    // 列名/变量名匹配键：全半角、大小写、空白与常见分隔符不敏感
    function matchKey(text) {
        var s = String(text === null || text === undefined ? "" : text)
        if (s.normalize) s = s.normalize("NFKC")
        return s.toLowerCase().replace(/[\s\u3000_\-·.()（）]+/g, "")
    }

    /**
     * 模板变量 → 表格列。saved 是上次为该模板保存的对应关系（键为变量名或 id，值为列名）；
     * 先精确匹配，再按 matchKey 归一化匹配。
     */
    function autoBindings(variables, columns, saved) {
        var set = Object.create(null)
        var byKey = Object.create(null)
        for (var i = 0; i < columns.length; i++) {
            set[columns[i]] = true
            var key = matchKey(columns[i])
            if (key && !byKey[key]) byKey[key] = columns[i]
        }
        function pick(wanted) {
            if (!wanted) return ""
            if (set[wanted]) return wanted
            return byKey[matchKey(wanted)] || ""
        }
        var bindings = {}
        var unmapped = []
        for (var v = 0; v < variables.length; v++) {
            var item = variables[v]
            var chosen = pick(saved && saved[item.id]) || pick(saved && saved[item.name]) || pick(item.name) || ""
            if (chosen) bindings[item.id] = chosen
            else unmapped.push(item.name)
        }
        return { bindings: bindings, unmapped: unmapped }
    }

    function clampCopies(value) {
        var n = Math.round(Number(value))
        if (!isFinite(n) || n < 1) n = 1
        if (n > 999) n = 999
        return n
    }

    /** 生成发给 POST /v1/print 的请求体（只保留非空绑定）。 */
    function buildPrintPayload(input) {
        var bindings = {}
        var map = input.bindings || {}
        for (var k in map) {
            if (Object.prototype.hasOwnProperty.call(map, k) && map[k]) bindings[k] = map[k]
        }
        var source = "WPS 表格"
        if (input.sheetName) source += " · " + input.sheetName + (input.address ? "!" + input.address : "")
        return {
            template: String(input.template),
            printer: String(input.printer),
            columns: (input.columns || []).slice(),
            rows: (input.rows || []).slice(),
            copies: clampCopies(input.copies),
            bindings: bindings,
            source: source
        }
    }

    function labelsPlanned(rowCount, copies) {
        var rows = Number(rowCount)
        if (!isFinite(rows) || rows < 0) rows = 0
        return Math.floor(rows) * clampCopies(copies)
    }

    // 打印通道的中文说明（桌面端返回 channel）
    function channelLabel(channel) {
        switch (channel) {
            case "native": return "ZPL 指令"
            case "raw": return "原始字节直发"
            case "gdi": return "驱动位图"
            default: return channel || "自动"
        }
    }

    /** 把桥接错误翻译成给操作员看的提示。 */
    function explainError(data) {
        if (!data) return "未知错误"
        var code = data.code || ""
        var message = data.error || "未知错误"
        switch (code) {
            case "no_template_dir": return "请先在 LWLabel 的「模板库 → 本地模板」中选择模板目录，再点刷新"
            case "no_rows": return "当前选区没有可打印的数据行"
            case "no_binding": return "没有变量对应到表格列：请在「字段对应」里手动选择"
            case "canvas_not_ready": return "LWLabel 窗口尚未就绪，请保持 LWLabel 打开后重试"
            case "timeout": return "LWLabel 长时间未响应：请查看 LWLabel 打印队列是否暂停，或重启 LWLabel"
            case "print_failed": return "打印失败：" + message
            default: return message + (code ? "（" + code + "）" : "")
        }
    }

    return {
        cellText: cellText,
        normalizeTable: normalizeTable,
        matchKey: matchKey,
        autoBindings: autoBindings,
        clampCopies: clampCopies,
        buildPrintPayload: buildPrintPayload,
        labelsPlanned: labelsPlanned,
        channelLabel: channelLabel,
        explainError: explainError
    }
})
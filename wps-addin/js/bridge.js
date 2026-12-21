// 与本机 LWLabel 桌面端本地桥（127.0.0.1:17878）通信的客户端
var LwBridge = (function () {
    "use strict"

    var DEFAULT_BASE = "http://127.0.0.1:17878"
    var base = DEFAULT_BASE

    function setBase(url) {
        var next = String(url || DEFAULT_BASE).replace(/\/+$/, "")
        base = next || DEFAULT_BASE
    }

    function getBase() {
        return base
    }

    /**
     * 发送一条 JSON 请求。resolve({ status, data })，网络不可达/超时 reject(Error)。
     * POST 一定带 X-LWLabel-Bridge 头：自定义头会触发 CORS 预检，普通网页无法用表单伪造打印请求。
     */
    function request(method, path, body, timeoutMs) {
        return new Promise(function (resolve, reject) {
            var xhr = new XMLHttpRequest()
            xhr.open(method, base + path, true)
            xhr.timeout = timeoutMs || 10000
            if (method === "POST") {
                xhr.setRequestHeader("Content-Type", "application/json")
                xhr.setRequestHeader("X-LWLabel-Bridge", "1")
            }
            xhr.onload = function () {
                var data = null
                try { data = JSON.parse(xhr.responseText || "{}") } catch (e) { data = null }
                if (!data || typeof data !== "object") {
                    reject(new Error("LWLabel 返回了无法识别的内容（HTTP " + xhr.status + "）"))
                    return
                }
                resolve({ status: xhr.status, data: data })
            }
            xhr.onerror = function () { reject(new Error("CONNECT")) }
            xhr.ontimeout = function () { reject(new Error("TIMEOUT")) }
            try {
                xhr.send(body === undefined || body === null ? null : JSON.stringify(body))
            } catch (e) {
                reject(e)
            }
        })
    }

    function unwrap(promise) {
        return promise.then(function (r) { return r.data })
    }

    return {
        DEFAULT_BASE: DEFAULT_BASE,
        setBase: setBase,
        getBase: getBase,
        request: request,
        health: function () { return unwrap(request("GET", "/v1/health", null, 4000)) },
        printers: function () { return unwrap(request("GET", "/v1/printers", null, 8000)) },
        templates: function () { return unwrap(request("GET", "/v1/templates", null, 15000)) },
        // 打印可能要等队列排完前面的任务：客户端超时略短于桌面端 180s 的回复超时
        print: function (payload) { return unwrap(request("POST", "/v1/print", payload, 175000)) }
    }
})()

if (typeof module !== "undefined" && module.exports) {
    module.exports = LwBridge
}
// LWLabel WPS 表格加载项 —— 功能区入口（整个加载项中第一个执行的脚本）

var LWLABEL_ENUM = {
    msoCTPDockPositionLeft: 0,
    msoCTPDockPositionRight: 2
}

// 加载项页面地址（去掉尾部 /ui/taskpane.html 之类的路径）
function LwLabelBaseUrl() {
    var e = decodeURI(document.location.toString())
    return e.substring(0, e.lastIndexOf("/"))
}

// 加载项入口：AddinLoad 时由 WPS 调用
function OnAddinLoad(ribbonUI) {
    if (typeof (window.Application.ribbonUI) != "object") {
        window.Application.ribbonUI = ribbonUI
    }
    if (typeof (window.Application.Enum) != "object") {
        window.Application.Enum = LWLABEL_ENUM
    }
    return true
}

function LwLabelShowPane() {
    var app = window.Application
    var tsId = app.PluginStorage.getItem("lwlabel_taskpane_id")
    if (!tsId) {
        var tskpane = app.CreateTaskPane(LwLabelBaseUrl() + "/ui/taskpane.html")
        tskpane.DockPosition = app.Enum.msoCTPDockPositionRight
        tskpane.Width = 400
        app.PluginStorage.setItem("lwlabel_taskpane_id", tskpane.ID)
        tskpane.Visible = true
    } else {
        var pane = app.GetTaskPane(tsId)
        pane.Visible = true
    }
}

function OnAction(control) {
    var eleId = control.Id
    switch (eleId) {
        case "btnLwLabelPane":
            LwLabelShowPane()
            break
        case "btnLwLabelRefresh":
            // 任务窗格轮询这个键：打开面板并重新读取当前选区
            try { window.Application.PluginStorage.setItem("lwlabel_pending_action", "refresh") } catch (e) {}
            LwLabelShowPane()
            break
        default:
            break
    }
    return true
}

function GetImage(control) {
    switch (control.Id) {
        case "btnLwLabelPane":
            return "images/print.svg"
        case "btnLwLabelRefresh":
            return "images/refresh.svg"
        default:
            return "images/print.svg"
    }
}

function OnGetEnabled(control) {
    return true
}
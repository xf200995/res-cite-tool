'use strict';

// 场景进程脚本：由 package.json 的 "scene-script" 声明。
// 注意：Creator 2.4 的 scene-script 要求消息处理函数直接平铺在 module.exports 上，
// 不能再包一层 messages（那是面板扩展 main.js 的写法）。
// 参考 Quick Editor 的 Q 键功能（active-curr-node）：切换选中节点的显隐。

module.exports = {
  // 以第一个选中节点的 active 状态为基准，把所有选中节点切换为相反状态
  'toggle-node-active': function (event) {
    var count = 0;
    var active = null;

    try {
      var uuids = Editor.Selection.curSelection('node');
      if (uuids && uuids.length > 0) {
        var ref = cc.engine.getInstanceById(uuids[0]);
        active = ref ? !ref.active : true;

        for (var i = 0; i < uuids.length; i++) {
          var node = cc.engine.getInstanceById(uuids[i]);
          if (node) {
            node.active = active;
            count++;
          }
        }
      }
    } catch (e) {
      Editor.error('[res-cite-tool] toggle node active failed: ' + (e && e.message));
      if (event && event.reply) {
        event.reply(null, { ok: false, error: String((e && e.message) || e) });
      }
      return;
    }

    if (event && event.reply) {
      event.reply(null, { ok: true, count: count, active: active });
    }
  },
};

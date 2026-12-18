'use strict';

var fs = require('fs');
var nodePath = require('path');

var DEFAULT_SHORTCUT = {
  code: 'F12',
  key: 'F12',
  ctrl: false,
  alt: false,
  shift: true,
  meta: false,
  label: 'Shift+F12',
};

// 快速查找搜索框的默认快捷键
var DEFAULT_SEARCH_SHORTCUT = {
  code: 'F1',
  key: 'F1',
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  label: 'F1',
};

// 切换选中节点显隐的默认快捷键（参考 Quick Editor 的 Q 键）
var DEFAULT_NODE_ACTIVE_SHORTCUT = {
  code: 'KeyQ',
  key: 'q',
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  label: 'Q',
};

var MODIFIER_CODES = {
  ControlLeft: true,
  ControlRight: true,
  AltLeft: true,
  AltRight: true,
  ShiftLeft: true,
  ShiftRight: true,
  MetaLeft: true,
  MetaRight: true,
  OSLeft: true,
  OSRight: true,
  CapsLock: true,
};

function isMac () {
  return process.platform === 'darwin';
}

function displayKey (combo) {
  var code = combo.code || '';
  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(3);
  }
  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(5);
  }
  var key = String(combo.key || '');
  if (key === ' ') {
    return 'Space';
  }
  if (key.length === 1) {
    return key.toUpperCase();
  }
  return key;
}

function formatLabel (combo) {
  var parts = [];
  if (combo.ctrl) {
    parts.push('Ctrl');
  }
  if (combo.alt) {
    parts.push('Alt');
  }
  if (combo.shift) {
    parts.push('Shift');
  }
  if (combo.meta) {
    parts.push(isMac() ? 'Cmd' : 'Meta');
  }
  parts.push(displayKey(combo));
  return parts.join('+');
}

function isValidCombo (combo, allowBare) {
  var code = String(combo.code || '');
  var key = String(combo.key || '');

  if (!code && !key) {
    return false;
  }
  if (MODIFIER_CODES[code]) {
    return false;
  }

  var hasCommandModifier = !!(combo.ctrl || combo.alt || combo.meta);
  var isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(code) || /^F([1-9]|1[0-9]|2[0-4])$/.test(key);

  // 纯字母/数字、仅 Shift+字母 不占用（避免劫持正常输入）
  // allowBare 用于单键场景（如切换节点显隐），运行时会先探测输入状态，避开文本框
  if (!hasCommandModifier && !isFunctionKey) {
    if (!allowBare) {
      return false;
    }
    // 单键只接受纯字母/数字，避免注册到过分奇怪的按键
    if (!/^Key[A-Z]$/.test(code) && !/^Digit[0-9]$/.test(code) &&
        !/^[a-zA-Z0-9]$/.test(key)) {
      return false;
    }
  }

  // Ctrl+Alt+Delete 系统保留
  if (combo.ctrl && combo.alt && String(key).toUpperCase() === 'DELETE') {
    return false;
  }

  return true;
}

/**
 * 把来自面板/配置文件的快捷键对象规整为内部结构；无效返回 null。
 * @param {object} raw
 * @param {boolean} allowBare 是否允许注册无修饰键的单键（字母/数字）
 */
function normalize (raw, allowBare) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  var combo = {
    code: typeof raw.code === 'string' ? raw.code : '',
    key: typeof raw.key === 'string' ? raw.key : '',
    ctrl: !!raw.ctrl,
    alt: !!raw.alt,
    shift: !!raw.shift,
    meta: !!raw.meta,
  };
  if (!isValidCombo(combo, allowBare)) {
    return null;
  }
  combo.label = formatLabel(combo);
  return combo;
}

function load (filePath) {
  var settings = {
    shortcut: DEFAULT_SHORTCUT,
    searchShortcut: DEFAULT_SEARCH_SHORTCUT,
    nodeActiveShortcut: DEFAULT_NODE_ACTIVE_SHORTCUT,
  };
  if (!filePath) {
    return settings;
  }
  try {
    if (!fs.existsSync(filePath)) {
      return settings;
    }
    var raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    var shortcut = normalize(raw && raw.shortcut);
    if (shortcut) {
      settings.shortcut = shortcut;
    }
    var searchShortcut = normalize(raw && raw.searchShortcut);
    if (searchShortcut) {
      settings.searchShortcut = searchShortcut;
    }
    var nodeActiveShortcut = normalize(raw && raw.nodeActiveShortcut, true);
    if (nodeActiveShortcut) {
      settings.nodeActiveShortcut = nodeActiveShortcut;
    }
  } catch (e) {
    // 配置损坏时回退默认值
  }
  return settings;
}

function save (filePath, settings) {
  if (!filePath) {
    return false;
  }
  var dir = nodePath.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify({
    shortcut: settings && settings.shortcut,
    searchShortcut: settings && settings.searchShortcut,
    nodeActiveShortcut: settings && settings.nodeActiveShortcut,
  }, null, 2), 'utf8');
  return true;
}

/**
 * 是否适合注册为系统级回退快捷键：带修饰键或功能键。
 * 纯字母单键绝不能注册 globalShortcut，否则会劫持系统所有输入。
 */
function isGlobalSafe (combo) {
  if (!combo) {
    return false;
  }
  if (combo.ctrl || combo.alt || combo.meta) {
    return true;
  }
  return /^F([1-9]|1[0-9]|2[0-4])$/.test(String(combo.code || '')) ||
         /^F([1-9]|1[0-9]|2[0-4])$/.test(String(combo.key || ''));
}

function matchShortcut (input, shortcut) {
  if (!input || !shortcut) {
    return false;
  }
  if (input.type !== 'keyDown' || input.isAutoRepeat) {
    return false;
  }
  if (!!input.control !== !!shortcut.ctrl) {
    return false;
  }
  if (!!input.alt !== !!shortcut.alt) {
    return false;
  }
  if (!!input.shift !== !!shortcut.shift) {
    return false;
  }
  if (!!input.meta !== !!shortcut.meta) {
    return false;
  }
  var code = input.code || '';
  if (shortcut.code && code) {
    return code === shortcut.code;
  }
  return String(input.key || '').toLowerCase() === String(shortcut.key || '').toLowerCase();
}

/**
 * 仅在 before-input-event 不可用时回退到 globalShortcut，需要 Electron accelerator 字符串。
 */
function toAccelerator (combo) {
  if (!combo) {
    return null;
  }
  var parts = [];
  if (combo.ctrl) {
    parts.push('Control');
  }
  if (combo.alt) {
    parts.push('Alt');
  }
  if (combo.shift) {
    parts.push('Shift');
  }
  if (combo.meta) {
    parts.push(isMac() ? 'Command' : 'Super');
  }

  var code = String(combo.code || '');
  var key = '';
  if (/^Key[A-Z]$/.test(code)) {
    key = code.slice(3);
  } else if (/^Digit[0-9]$/.test(code)) {
    key = code.slice(5);
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) {
    key = code;
  } else if (code === 'ArrowUp') {
    key = 'Up';
  } else if (code === 'ArrowDown') {
    key = 'Down';
  } else if (code === 'ArrowLeft') {
    key = 'Left';
  } else if (code === 'ArrowRight') {
    key = 'Right';
  } else if (code === 'Space') {
    key = 'Space';
  } else if (code === 'Escape') {
    key = 'Escape';
  } else if (combo.key && combo.key.length <= 3) {
    key = combo.key.toUpperCase();
  }

  if (!key) {
    return null;
  }
  parts.push(key);
  return parts.join('+');
}

module.exports = {
  DEFAULT_SHORTCUT: DEFAULT_SHORTCUT,
  DEFAULT_SEARCH_SHORTCUT: DEFAULT_SEARCH_SHORTCUT,
  DEFAULT_NODE_ACTIVE_SHORTCUT: DEFAULT_NODE_ACTIVE_SHORTCUT,
  normalize: normalize,
  formatLabel: formatLabel,
  load: load,
  save: save,
  matchShortcut: matchShortcut,
  toAccelerator: toAccelerator,
  isGlobalSafe: isGlobalSafe,
};

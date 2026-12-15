'use strict';
const { createNetdiskProvider } = require('./netdisk');
const { UA } = require('../util');

module.exports = createNetdiskProvider({
  id: 'quark',
  name: '夸克网盘',
  api: 'https://drive-pc.quark.cn',
  origin: 'https://pan.quark.cn',
  ua: UA,
  buildHeaders(settings) {
    const h = {
      'user-agent': UA,
      'origin': this.origin,
      'referer': this.origin + '/',
      'accept': 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
    };
    const cookie = String(settings?.quarkCookie || '').trim();
    if (cookie) h.cookie = cookie;
    return h;
  },
});

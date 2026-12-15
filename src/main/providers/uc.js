'use strict';
const { createNetdiskProvider } = require('./netdisk');
const { cookieHeaderToObject } = require('./common');
const { UA } = require('../util');

const UC_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

module.exports = createNetdiskProvider({
  id: 'uc',
  name: 'UC 网盘',
  api: 'https://pc-api.uc.cn',
  origin: 'https://drive.uc.cn',
  ua: UC_UA,
  buildHeaders(settings) {
    const h = {
      'user-agent': UC_UA,
      'origin': this.origin,
      'referer': this.origin + '/',
      'accept': 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
    };
    const cookie = String(settings?.ucCookie || '').trim();
    if (cookie) {
      h.cookie = cookie;
      const map = cookieHeaderToObject(cookie);
      if (map.ctoken) h['x-csrf-token'] = map.ctoken;
    }
    return h;
  },
});

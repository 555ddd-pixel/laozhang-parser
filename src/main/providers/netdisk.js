'use strict';
const { requestJson, deepFind, okJson, extractShareId, extractPasscode } = require('./common');

/**
 * 夸克 / UC 共用同一套云盘 OpenAPI 协议：
 *   POST {api}/1/clouddrive/share/sharepage/token
 *   GET  {api}/1/clouddrive/share/sharepage/detail
 *   POST {api}/1/clouddrive/file/download
 * 两者差异在业务主机、UA/Cookie 与 CSRF 要求。
 */
function createNetdiskProvider(cfg) {
  const Q = '?pr=ucpro&fr=pc&uc_param_str=';

  async function callJson(url, opts, fallback) {
    const j = await requestJson(url, opts);
    return okJson(j, fallback);
  }

  async function getTokenAndList(shareUrl, passcode, settings) {
    const pwdId = extractShareId(shareUrl);
    if (!pwdId) throw new Error(`无法从链接中识别${cfg.name}分享 ID`);
    const pwd = passcode || extractPasscode(shareUrl);
    const headers = cfg.buildHeaders(settings);

    let tokenJson;
    try {
      tokenJson = await callJson(`${cfg.api}/1/clouddrive/share/sharepage/token${Q}`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ pwd_id: pwdId, passcode: pwd }),
      }, `${cfg.name}获取分享令牌失败`);
    } catch (e) {
      if (/提取码|passcode/i.test(e.message)) throw new Error('提取码错误，请检查后重试');
      throw e;
    }
    const stoken = deepFind(tokenJson.data, ['stoken']);
    if (!stoken) throw new Error(`${cfg.name}未返回分享令牌（stoken），可能接口策略已变更`);

    const files = [];
    const warnings = [];
    let rootTitle = '';

    async function listDir(pdir, prefix, depth) {
      if (depth > 4 || files.length > 300) { warnings.push('目录层级过深或文件过多，已截断'); return; }
      const pageSize = 100;
      let page = 1;
      while (page <= 5) {
        const url = `${cfg.api}/1/clouddrive/share/sharepage/detail${Q}&pwd_id=${encodeURIComponent(pwdId)}&stoken=${encodeURIComponent(stoken)}&pdir_fid=${encodeURIComponent(pdir)}&force=0&_page=${page}&_size=${pageSize}&_fetch_banner=0&_fetch_share=${page === 1 ? 1 : 0}&_fetch_total=1&_sort=file_type:asc,file_name:asc`;
        const j = await callJson(url, { method: 'GET', headers }, `${cfg.name}读取分享目录失败`);
        if (page === 1 && !rootTitle) rootTitle = deepFind(j.data, ['title']) || '';
        const list = (j.data && j.data.list) || [];
        if (!list.length) break;
        for (const item of list) {
          const isDir = !!item.dir || item.file_type === 0;
          const name = item.file_name || item.name || '未命名';
          if (isDir) {
            await listDir(item.fid, `${prefix}${name}/`, depth + 1);
          } else {
            files.push({
              name: `${prefix}${name}`,
              size: Number(item.size) || 0,
              isDir: false,
              ref: {
                provider: cfg.id,
                pwdId,
                stoken,
                fid: item.fid,
                fidToken: item.share_fid_token || item.fid_token || '',
              },
            });
          }
        }
        const total = Number(deepFind(j.data, ['total'])) || list.length;
        if (list.length < pageSize || page * pageSize >= total) break;
        page++;
      }
    }

    await listDir('0', '', 0);
    return { provider: cfg.id, providerName: cfg.name, title: rootTitle || `${cfg.name}分享`, files, warnings, pwdId, stoken };
  }

  function downloadCandidates(ref, settings) {
    const headers = cfg.buildHeaders(settings);
    const jsonHeaders = { ...headers, 'content-type': 'application/json' };
    const bodies = [];
    const base = { fids: [ref.fid], pwd_id: ref.pwdId, stoken: ref.stoken };
    if (cfg.id === 'uc') {
      bodies.push({ ...base, fids_token: [ref.fidToken], fid_token: [ref.fidToken] });
    } else {
      bodies.push({ ...base, fid_token: [ref.fidToken] });
    }
    return [
      { url: `${cfg.api}/1/clouddrive/file/download${Q}`, headers: jsonHeaders, body: bodies[0] },
      { url: `${cfg.api}/1/clouddrive/share/sharepage/download${Q}`, headers: jsonHeaders, body: bodies[0] },
    ];
  }

  async function resolveDownload(ref, settings) {
    let lastErr = null;
    for (const cand of downloadCandidates(ref, settings)) {
      try {
        const j = await requestJson(cand.url, { method: 'POST', headers: cand.headers, body: JSON.stringify(cand.body) });
        if (j && Number(j.code) === 0) {
          const url = deepFind(j.data, ['download_url', 'downloadUrl', 'url']);
          if (url && /^https?:\/\//.test(url)) {
            return {
              url,
              headers: {
                'User-Agent': cfg.ua,
                'Referer': cfg.origin + '/',
                'Accept': '*/*',
              },
            };
          }
        }
        lastErr = j ? require('./common').apiError(j, `${cfg.name}取链失败`) : new Error(`${cfg.name}取链失败`);
        if (lastErr.message && /提取码|不存在|过期/.test(lastErr.message)) break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (lastErr) {
      if (/Cookie|凭证|登录|401|403|41004/i.test(lastErr.message)) {
        throw new Error(`${lastErr.message}。请在「设置 → 账号凭证」中填写${cfg.name} Cookie 后重试`);
      }
      throw lastErr;
    }
    throw new Error(`${cfg.name}未返回可用的下载直链`);
  }

  return { id: cfg.id, name: cfg.name, parse: getTokenAndList, resolveDownload };
}

module.exports = { createNetdiskProvider };

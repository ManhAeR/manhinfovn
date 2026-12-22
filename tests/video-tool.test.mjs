// Tests for the pure helpers of the video page (public/js/ho-tro-tai.js, region "video-helpers"). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/ho-tro-tai.js', import.meta.url), 'utf8');
const region = src.match(/\/\/ #region video-helpers[\s\S]*?\/\/ #endregion video-helpers/);
assert.ok(region, 'video-helpers region not found in ho-tro-tai.js');
const { videoLinkIn, pickVideoRelease } = new Function(region[0] + '\nreturn { videoLinkIn, pickVideoRelease };')();

test('finds the platform, also inside shared text', () => {
  assert.equal(videoLinkIn('https://www.youtube.com/watch?v=abc').platform.name, 'YouTube');
  assert.equal(videoLinkIn('https://youtu.be/abc').platform.name, 'YouTube');
  assert.equal(videoLinkIn('https://www.youtube.com/shorts/abc').platform.name, 'YouTube');
  const shared = videoLinkIn('Xem video này https://vt.tiktok.com/ZSsKsqSFj/ hay lắm');
  assert.equal(shared.platform.name, 'TikTok');
  assert.equal(shared.url, 'https://vt.tiktok.com/ZSsKsqSFj/');
  assert.equal(videoLinkIn('https://www.facebook.com/reel/1668570768419').platform.name, 'Facebook');
  assert.equal(videoLinkIn('https://fb.watch/abc').platform.name, 'Facebook');
});

test('drops punctuation that chat text leaves after the link', () => {
  assert.equal(videoLinkIn('Xem nè (https://youtu.be/abc).').url, 'https://youtu.be/abc');
  assert.equal(videoLinkIn('Video hay: https://youtu.be/abc, xem đi').url, 'https://youtu.be/abc');
  assert.equal(videoLinkIn('"https://www.youtube.com/watch?v=abc&t=5"…').url, 'https://www.youtube.com/watch?v=abc&t=5');
  assert.equal(videoLinkIn('https://vt.tiktok.com/ZSsKsqSFj/!').url, 'https://vt.tiktok.com/ZSsKsqSFj/'); // the slash belongs to the link
});

test('rejects look-alike hosts and bare text', () => {
  for (const bad of ['', 'abc', 'youtube.com/watch?v=1', 'https://evilyoutube.com.example/x', 'https://example.com/youtube.com/x', 'https://tiktok.com.evil.io/x', 'javascript:alert(1)']) {
    assert.equal(videoLinkIn(bad), null, bad);
  }
});

const asset = (name, extra = {}) => ({ name, size: 31457280, browser_download_url: `https://github.com/ManhAeR/cac-du-an-cua-toi/releases/download/v1/${name}`, ...extra });

test('picks the newest published Windows app release, with its checksum', () => {
  const rel = pickVideoRelease([
    { draft: true, assets: [asset('ManhNT-Video-Downloader-v9.0.0.zip')] },
    { prerelease: true, assets: [asset('ManhNT-Video-Downloader-v8.0.0.zip')] },
    { assets: [asset('Quan-ly-van-ban-den-v2.zip')] }, // another project in the same repo
    { published_at: '2026-12-01T00:00:00Z', assets: [asset('ManhNT-Video-Downloader-v1.1.0.zip'), asset('ManhNT-Video-Downloader-v1.1.0.zip.sha256')] },
  ]);
  assert.equal(rel.version, '1.1.0');
  assert.match(rel.url, /ManhNT-Video-Downloader-v1\.1\.0\.zip$/);
  assert.match(rel.sha, /\.sha256$/);
  assert.equal(rel.size, 31457280);
});

test('no usable release: null (page keeps the contact button)', () => {
  assert.equal(pickVideoRelease([]), null);
  assert.equal(pickVideoRelease({ message: 'API rate limit exceeded' }), null);
  assert.equal(pickVideoRelease([{ assets: [asset('ManhNT-Video-Downloader-v1.0.0.zip', { browser_download_url: 'https://evil.example/x.zip' })] }]), null);
});

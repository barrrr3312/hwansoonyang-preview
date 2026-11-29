'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ORIGIN = 'https://www.hwansoo.top';
const BOARD = ORIGIN + '/bbs/board.php';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function detailUrl(input) {
  try {
    const url = new URL(input, ORIGIN);
    const id = url.searchParams.get('wr_id');
    if (url.origin === ORIGIN && url.pathname === '/bbs/board.php' &&
        url.searchParams.getAll('bo_table').join('|') === 'pets' &&
        url.searchParams.getAll('wr_id').length === 1 && /^[1-9]\d*$/.test(id || '')) {
      return BOARD + '?bo_table=pets&wr_id=' + id;
    }
  } catch {}
  return null;
}

function sourceId(url) {
  return new URL(url).searchParams.get('wr_id');
}

function readNumber(value) {
  const text = String(value ?? '').trim();
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)
    ? Number(text.replace(/,/g, ''))
    : NaN;
}

function checkResponse(response) {
  const code = response?.status();
  if (!response?.ok()) {
    const error = new Error('HTTP ' + (code ?? 'no response'));
    error.stopCollection = [401, 403, 429].includes(code);
    throw error;
  }
  return response.url();
}

function listingUrl(url, page) {
  const parsed = new URL(url);
  return parsed.origin === ORIGIN && parsed.pathname === '/bbs/board.php' &&
    parsed.searchParams.get('bo_table') === 'pets' && !parsed.searchParams.has('wr_id') &&
    (parsed.searchParams.get('page') || '1') === String(page);
}

function listingEnd(info, page, added) {
  if (!info.listFound || !added) return 'unverified-listing';
  if (!info.pagerFound && page === 1 && info.total === added) return 'last-page';
  if (!info.pagerFound || info.activePage !== page) return 'unverified-pagination';
  if (info.hasLaterPage) return 'continue';
  return info.hasNextControl ? 'unverified-pagination' : 'last-page';
}

async function discover(page, {pages, delay, interrupted=()=>false, beforeListing, afterListing}) {
  const found = new Map();
  const errors = [];
  let end = 'page-limit';
  let pagesRead = 0;
  let declaredTotal = null;
  for (let number = 1; number <= pages; number++) {
    if (interrupted()) { end = 'interrupted'; break; }
    try {
      const url = BOARD + '?bo_table=pets&page=' + number;
      if(beforeListing)beforeListing(url);
      const response = await page.goto(url, {waitUntil:'domcontentloaded'});
      if (!listingUrl(checkResponse(response), number)) throw Error('Unexpected listing URL');
      await wait(700);
      const listing = await page.evaluate(current => {
        const countPattern = /전체\s*([\d,]+)\s*(?:건|\/\s*(\d+)\s*페이지)/;
        const count = document.body.innerText.match(countPattern);
        const detailLinks = scope => Array.from(scope?.querySelectorAll('a[href]')||[]).filter(a=>{
          const url=new URL(a.href);
          return url.origin===location.origin&&url.pathname===location.pathname&&
            url.searchParams.get('bo_table')==='pets'&&/^\d+$/.test(url.searchParams.get('wr_id')||'');
        });
        const list = document.querySelector('#bo_list, .bo_list, .board-list') ||
          (count ? document.querySelector('main, [role="main"]') || document.body : null);
        const pager = document.querySelector('.pg_wrap .pg, .pg_wrap, .pagination');
        const active = pager?.querySelector('.pg_current, [aria-current="page"], .active');
        const activeText = count?.[2] || active?.textContent.match(/\d+/)?.[0];
        const cards = detailLinks(list);
        const headings = cards.filter(a=>a.closest('.bo_tit, .td_subject, .bo-subject, .board-list-subject'));
        const paginationLinks = Array.from(document.querySelectorAll('a[href]')).filter(a => {
          const url = new URL(a.href);
          return url.origin === location.origin && url.pathname === location.pathname &&
            url.searchParams.get('bo_table') === 'pets' && !url.searchParams.has('wr_id') &&
            /^[1-9]\d*$/.test(url.searchParams.get('page')||'') &&
            [...url.searchParams].every(([key,value])=>key==='bo_table'||key==='page'||!value);
        });
        const hasLaterPage = paginationLinks.some(a=>Number(new URL(a.href).searchParams.get('page'))>current);
        return {
          listFound: !!list,
          pagerFound: !!pager||paginationLinks.length>0,
          activePage: Number(activeText),
          hasLaterPage,
          hasNextControl: !!pager?.querySelector('.pg_next, .pg_end, [rel="next"]'),
          total: count ? Number(count[1].replace(/,/g, '')) : null,
          links: (headings.length ? headings : cards).map(a => ({
            name: a.textContent.replace(/\s+/g, ' ').trim(),
            url: a.href
          }))
        };
      }, number);
      if (declaredTotal === null) declaredTotal = listing.total;
      const before = found.size;
      const added=[];
      for (const item of listing.links) {
        const url = detailUrl(item.url);
        if (url && item.name && item.name.length <= 110 && !found.has(url)) {
          found.set(url, item.name);
          added.push({name:item.name,url,sourceId:sourceId(url)});
        }
      }
      if(afterListing)await afterListing(added,number);
      const state = listingEnd(listing, number, found.size - before);
      pagesRead++;
      if (state === 'last-page') {
        if (declaredTotal !== null && declaredTotal !== found.size) {
          end = 'listing-count-mismatch';
          errors.push({scope:'listing', page:number, error:end});
        } else {
          end = state;
        }
        break;
      }
      if (state !== 'continue') { end = state; errors.push({scope:'listing', page:number, error:state}); break; }
    } catch (error) {
      end = error.stopCollection ? 'access-denied' : 'listing-error';
      errors.push({scope:'listing', page:number, error:error.message});
      break;
    }
    await wait(delay);
  }
  return {found, errors, end, pagesRead, declaredTotal};
}

async function openDetail(page, url) {
  const response = await page.goto(url, {waitUntil:'domcontentloaded'});
  if (detailUrl(checkResponse(response)) !== url) throw Error('Unexpected detail URL');
  await wait(700);
  if (detailUrl(page.url()) !== url) throw Error('Detail page redirected');
}

function atomicJson(filename, data) {
  const temporary = filename + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(temporary, filename);
}

function runDirectory(root, type) {
  fs.mkdirSync(root, {recursive:true});
  return fs.mkdtempSync(path.join(root, type + '-'));
}

module.exports = {ORIGIN, BOARD, detailUrl, sourceId, readNumber, listingEnd, discover, openDetail, atomicJson, runDirectory, wait};


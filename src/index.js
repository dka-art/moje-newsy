// Cloudflare Worker (nowy model: Workers + Static Assets)
// Obsługuje:
//   GET /api/news   -> pobiera i parsuje kanały RSS, zwraca JSON
//   wszystko inne    -> serwuje pliki statyczne z folderu /public (przez binding env.ASSETS)

const SOURCES = [
  { id: "myapple", name: "MyApple.pl", homepage: "https://myapple.pl/", feed: "https://myapple.pl/news_posts.atom", color: "#8E8E93" },
  { id: "tabletowo", name: "Tabletowo", homepage: "https://www.tabletowo.pl/", feed: "https://www.tabletowo.pl/feed", color: "#0071E3" },
  { id: "bankier", name: "Bankier.pl", homepage: "https://www.bankier.pl/", feed: "https://www.bankier.pl/rss/wiadomosci.xml", color: "#1F8A4C" },
  { id: "spidersweb", name: "Spider's Web", homepage: "https://spidersweb.pl/", feed: "https://spidersweb.pl/api/post/feed/feed-gn", color: "#111111" },
  { id: "tablety", name: "Tablety.pl", homepage: "https://www.tablety.pl/", feed: "https://www.tablety.pl/feed", color: "#FF9500" },
  { id: "antyweb", name: "Antyweb", homepage: "https://antyweb.pl/", feed: "https://antyweb.pl/feed", color: "#E0393E" },
  { id: "instalki", name: "Instalki.pl", homepage: "https://www.instalki.pl/", feed: "https://www.instalki.pl/feed", color: "#5856D6" },
  { id: "thinkapple", name: "ThinkApple", homepage: "https://thinkapple.pl/", feed: "https://thinkapple.pl/feed", color: "#A2845E" },
  { id: "dailyweb", name: "DailyWeb.pl", homepage: "https://dailyweb.pl/", feed: "https://dailyweb.pl/feed", color: "#FF2D55" },
  { id: "gsmmaniak", name: "GSMmaniaK", homepage: "https://www.gsmmaniak.pl/", feed: "https://www.gsmmaniak.pl/feed", color: "#34C759" },
];

const ITEMS_PER_SOURCE = 5;
const CACHE_TTL_SECONDS = 900; // 15 minut

function decodeEntities(str) {
  if (!str) return "";
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function stripTags(str) {
  if (!str) return "";
  return decodeEntities(str.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function matchTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function matchAttr(block, tag, attr) {
  const re = new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["'][^>]*/?>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function findImage(block) {
  let url = matchAttr(block, "enclosure", "url");
  if (url) return url;
  url = matchAttr(block, "media:content", "url");
  if (url) return url;
  url = matchAttr(block, "media:thumbnail", "url");
  if (url) return url;
  const imgMatch = block.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch) return imgMatch[1];
  return null;
}

function parseFeed(xml) {
  const items = [];
  const itemBlocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  const entryBlocks = xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
  const blocks = itemBlocks.length ? itemBlocks : entryBlocks;

  for (const block of blocks) {
    const title = stripTags(matchTag(block, "title"));
    let link = matchTag(block, "link");
    if (!link) {
      link = matchAttr(block, "link", "href");
    } else if (link.includes("<")) {
      link = matchAttr(block, "link", "href") || stripTags(link);
    }
    link = decodeEntities(link).trim();

    const pubDateRaw =
      matchTag(block, "pubDate") ||
      matchTag(block, "published") ||
      matchTag(block, "dc:date") ||
      matchTag(block, "updated");
    const pubDate = pubDateRaw ? new Date(pubDateRaw) : null;

    const descRaw =
      matchTag(block, "description") ||
      matchTag(block, "content:encoded") ||
      matchTag(block, "summary") ||
      matchTag(block, "content");
    const description = stripTags(descRaw).slice(0, 220);

    const image = findImage(block);

    if (title && link) {
      items.push({
        title,
        link,
        description,
        image,
        pubDate: pubDate && !isNaN(pubDate) ? pubDate.toISOString() : null,
      });
    }
  }

  items.sort((a, b) => {
    if (!a.pubDate) return 1;
    if (!b.pubDate) return -1;
    return new Date(b.pubDate) - new Date(a.pubDate);
  });

  return items.slice(0, ITEMS_PER_SOURCE);
}

async function fetchSource(source) {
  try {
    const res = await fetch(source.feed, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PersonalNewsReader/1.0)",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const items = parseFeed(xml);
    return { ...source, items, ok: true };
  } catch (err) {
    return { ...source, items: [], ok: false, error: String(err && err.message ? err.message : err) };
  }
}

async function handleNewsApi(request) {
  const cacheKey = new Request(request.url, request);
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const results = await Promise.all(SOURCES.map(fetchSource));

  const body = JSON.stringify({
    generatedAt: new Date().toISOString(),
    sources: results,
  });

  const response = new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`,
    },
  });

  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/news") {
      const response = await handleNewsApi(request);
      ctx.waitUntil(caches.default.put(new Request(request.url, request), response.clone()));
      return response;
    }

    // Wszystko inne serwujemy jako pliki statyczne z /public
    return env.ASSETS.fetch(request);
  },
};

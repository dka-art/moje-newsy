// Cloudflare Worker (nowy model: Workers + Static Assets)
// Obsługuje:
//   GET /api/news   -> pobiera i parsuje kanały RSS, zwraca JSON
//   wszystko inne    -> serwuje pliki statyczne z folderu /public (przez binding env.ASSETS)

const SOURCES = [
  {
    id: "myapple",
    name: "MyApple.pl",
    homepage: "https://myapple.pl/",
    feeds: ["https://myapple.pl/posts/rodzaj/news/feed", "https://myapple.pl/news_posts.atom", "https://myapple.pl/feed"],
    color: "#8E8E93",
  },
  { id: "tabletowo", name: "Tabletowo", homepage: "https://www.tabletowo.pl/", feeds: ["https://www.tabletowo.pl/feed"], color: "#0071E3" },
  { id: "bankier", name: "Bankier.pl", homepage: "https://www.bankier.pl/", feeds: ["https://www.bankier.pl/rss/wiadomosci.xml"], color: "#1F8A4C" },
  { id: "spidersweb", name: "Spider's Web", homepage: "https://spidersweb.pl/", feeds: ["https://spidersweb.pl/api/post/feed/feed-gn", "https://spidersweb.pl/feed"], color: "#111111" },
  {
    id: "tablety",
    name: "Tablety.pl",
    homepage: "https://www.tablety.pl/",
    feeds: ["https://www.tablety.pl/feed", "https://www.tablety.pl/feed/rss2", "https://www.tablety.pl/aktualnosci/feed"],
    color: "#FF9500",
  },
  { id: "antyweb", name: "Antyweb", homepage: "https://antyweb.pl/", feeds: ["https://antyweb.pl/feed"], color: "#E0393E" },
  { id: "instalki", name: "Instalki.pl", homepage: "https://www.instalki.pl/", feeds: ["https://www.instalki.pl/feed"], color: "#5856D6" },
  { id: "thinkapple", name: "ThinkApple", homepage: "https://thinkapple.pl/", feeds: ["https://thinkapple.pl/feed"], color: "#A2845E" },
  { id: "dailyweb", name: "DailyWeb.pl", homepage: "https://dailyweb.pl/", feeds: ["https://dailyweb.pl/feed"], color: "#FF2D55" },
  { id: "gsmmaniak", name: "GSMmaniaK", homepage: "https://www.gsmmaniak.pl/", feeds: ["https://www.gsmmaniak.pl/feed"], color: "#34C759" },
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

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
};

async function tryFeed(feedUrl) {
  const res = await fetch(feedUrl, {
    headers: FETCH_HEADERS,
    cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const items = parseFeed(xml);
  if (!items.length) throw new Error("Pusty kanał");
  return items;
}

async function fetchSource(source) {
  const candidates = source.feeds && source.feeds.length ? source.feeds : [source.feed];
  let lastError = "Brak adresu RSS";
  for (const feedUrl of candidates) {
    try {
      const items = await tryFeed(feedUrl);
      return { ...source, items, ok: true, feedUsed: feedUrl };
    } catch (err) {
      lastError = String(err && err.message ? err.message : err);
    }
  }
  return { ...source, items: [], ok: false, error: lastError };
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

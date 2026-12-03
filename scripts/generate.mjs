#!/usr/bin/env node
/**
 * GitHub Profile SVG Generator for @kittors
 * Zero external dependencies. Runs locally (via `gh` CLI or GITHUB_TOKEN)
 * and in GitHub Actions (via GITHUB_TOKEN).
 *
 * Unified Responsive Grid Geometry:
 * - Full-width SVGs: width=860, visible card rect x=6..854 (net width 848), bottom transparent gutter=12
 * - Half-width SVGs: width=430, visible card rect x=6..424 (net width 418), bottom transparent gutter=12
 * - Placed side-by-side with zero spaces (`</a><a ...>`):
 *   * Desktop (~896px): 430 + 430 = 860px (0.00px edge alignment with full-width cards, exact 12px center & row gutters)
 *   * Mobile (375px): max-width:100% stacks into clean centered single column with uniform 12px spacing
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT, "assets");
const USERNAME = process.env.GITHUB_USERNAME || "kittors";

// Unified outer/inner geometry
const FULL_W = 860;
const HALF_W = 430;
const PAD_X = 6;
const GUTTER_BOTTOM = 12;

// ---------------------------------------------------------------------------
// 1. Themes (Satin-inspired calm high-purity surfaces for GitHub Light & Dark)
// ---------------------------------------------------------------------------
const THEMES = {
  light: {
    cardBg: "#f7f7f9",
    cardBorder: "#e4e4e9",
    innerBg: "#ffffff",
    innerBorder: "#e7e7ec",
    trackBg: "#ebebef",
    divider: "#e6e6eb",
    textPrimary: "#1d1d1f",
    textSecondary: "#45454a",
    textMuted: "#68686f",
    textSubtle: "#7a7a82",
    ink: "#1d1d1f",
    inkSoft: "rgba(29,29,31,0.16)",
    flowStroke: "#cfd0d8",
    flowPulse: "#1d1d1f",
    success: "#248a3d",
    star: "#b26a00",
    areaTop: "rgba(29,29,31,0.11)",
    areaBottom: "rgba(29,29,31,0.00)",
    gridLine: "rgba(29,29,31,0.055)",
    satinAccent: "#1d1d1f",
    satinThumb: "#ffffff",
    swatchLightBg: "#ffffff",
    swatchLightBorder: "#e2e2e8",
    swatchDarkBg: "#15161a",
    swatchDarkBorder: "#2c2e36",
    swatchDarkLabel: "#9a9ea8",
  },
  dark: {
    cardBg: "#15171c",
    cardBorder: "#282c36",
    innerBg: "#1c1f26",
    innerBorder: "#2c313d",
    trackBg: "#252934",
    divider: "#262a34",
    textPrimary: "#f3f4f6",
    textSecondary: "#b4b8c2",
    textMuted: "#8d93a0",
    textSubtle: "#7f8694",
    ink: "#f3f4f6",
    inkSoft: "rgba(243,244,246,0.22)",
    flowStroke: "#383e4d",
    flowPulse: "#f3f4f6",
    success: "#30d158",
    star: "#e8b339",
    areaTop: "rgba(243,244,246,0.15)",
    areaBottom: "rgba(243,244,246,0.00)",
    gridLine: "rgba(255,255,255,0.06)",
    satinAccent: "#f3f4f6",
    satinThumb: "#15171c",
    swatchLightBg: "#ededf2",
    swatchLightBorder: "#d2d4dc",
    swatchDarkBg: "#111318",
    swatchDarkBorder: "#343946",
    swatchDarkLabel: "#a6acb8",
  },
};

const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';
const FONT_MONO =
  '"SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

const LANG_COLORS = {
  TypeScript: "#3178c6",
  Go: "#00ADD8",
  JavaScript: "#d4b72c",
  Python: "#3572A5",
  Kotlin: "#9568ff",
  Swift: "#F05138",
  Rust: "#dea584",
  Shell: "#89e051",
  C: "#555555",
  "C++": "#f34b7d",
};

const EXCLUDED_LANGS = new Set(["HTML", "CSS", "SCSS", "Less", "Makefile", "Dockerfile"]);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------------------------------------------------------------------------
// 2. Data Fetching (GraphQL via GITHUB_TOKEN or `gh` CLI)
// ---------------------------------------------------------------------------
const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    name
    login
    location
    followers { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          firstDay
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
    repositories(
      first: 100
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      nodes {
        name
        isArchived
        stargazerCount
        forkCount
        pushedAt
        primaryLanguage { name color }
        languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name color }
          }
        }
      }
    }
  }
}
`;

async function fetchGitHubData() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "kittors-profile-generator",
      },
      body: JSON.stringify({ query: GRAPHQL_QUERY, variables: { login: USERNAME } }),
    });
    if (!res.ok) {
      throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    if (json.errors?.length) {
      throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
    }
    return json.data.user;
  }

  const out = execFileSync(
    "gh",
    ["api", "graphql", "-f", `query=${GRAPHQL_QUERY}`, "-f", `login=${USERNAME}`],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }
  );
  const json = JSON.parse(out);
  if (json.errors?.length) {
    throw new Error(`gh graphql errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data.user;
}

function processStats(user) {
  const allNodes = user.repositories.nodes || [];
  const activeOrig = allNodes.filter(
    (r) => !r.isArchived && r.name.toLowerCase() !== USERNAME.toLowerCase()
  );

  const repoMap = new Map();
  for (const r of allNodes) {
    repoMap.set(r.name.toLowerCase(), r);
  }

  const totalStars = activeOrig.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
  const totalForks = activeOrig.reduce((sum, r) => sum + (r.forkCount || 0), 0);
  const totalRepos = activeOrig.length;

  const langBytes = new Map();
  const langColorMap = new Map();
  for (const r of activeOrig) {
    for (const edge of r.languages?.edges || []) {
      const name = edge.node.name;
      if (EXCLUDED_LANGS.has(name)) continue;
      langBytes.set(name, (langBytes.get(name) || 0) + edge.size);
      if (edge.node.color) langColorMap.set(name, edge.node.color);
    }
  }
  const totalCodeBytes = Array.from(langBytes.values()).reduce((a, b) => a + b, 0) || 1;
  const topLanguages = Array.from(langBytes.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, size]) => ({
      name,
      pct: (size / totalCodeBytes) * 100,
      color: LANG_COLORS[name] || langColorMap.get(name) || "#8e8e93",
    }));

  const cal = user.contributionsCollection.contributionCalendar;
  const weeks = (cal.weeks || []).map((w) => ({
    firstDay: w.firstDay,
    total: (w.contributionDays || []).reduce((s, d) => s + (d.contributionCount || 0), 0),
  }));
  const peakWeek = Math.max(...weeks.map((w) => w.total), 1);

  return {
    name: user.name || "yr",
    login: user.login || USERNAME,
    location: user.location || "Hefei",
    followers: user.followers?.totalCount || 0,
    totalStars,
    totalForks,
    totalRepos,
    totalContributions: cal.totalContributions || 0,
    weeks,
    peakWeek,
    topLanguages,
    repoMap,
    generatedMonth: formatMonth(new Date().toISOString()),
  };
}

// ---------------------------------------------------------------------------
// 3. Utilities
// ---------------------------------------------------------------------------
function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function formatMonth(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function repoMeta(stats, name, fallback = {}) {
  const found = stats.repoMap.get(name.toLowerCase());
  const stars = found?.stargazerCount ?? fallback.stars ?? 0;
  const forks = found?.forkCount ?? fallback.forks ?? 0;
  const pushed = formatMonth(found?.pushedAt) || fallback.pushed || stats.generatedMonth;
  const lang = fallback.lang || found?.primaryLanguage?.name || "Multi";
  const langColor =
    fallback.langColor ||
    LANG_COLORS[lang] ||
    found?.primaryLanguage?.color ||
    "#8e8e93";
  return { stars, forks, pushed, lang, langColor };
}

// Conservative SF Pro / Segoe UI character width estimator (calibrated against Chromium render)
function approxCharWidth(ch, fontSize) {
  if (ch === " ") return fontSize * 0.28;
  if ("ilI1.,;:|!'`".includes(ch)) return fontSize * 0.30;
  if ("fjrt()-/".includes(ch)) return fontSize * 0.39;
  if ("mwMW@%&".includes(ch)) return fontSize * 0.88;
  if (ch >= "A" && ch <= "Z") return fontSize * 0.72;
  if (ch >= "0" && ch <= "9") return fontSize * 0.63;
  return fontSize * 0.59;
}

function measureText(str, fontSize, isMono = false) {
  if (isMono) return str.length * fontSize * 0.62;
  let w = 0;
  for (const ch of str) w += approxCharWidth(ch, fontSize);
  return w;
}

function svgShell(width, height, title, extraStyles, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    .sans { font-family: ${FONT_SANS}; }
    .mono { font-family: ${FONT_MONO}; font-variant-numeric: tabular-nums; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
    ${extraStyles}
  </style>
  ${body}
</svg>
`;
}

function cardSurface(outerW, cardH, t) {
  const x = PAD_X + 0.5;
  const w = outerW - PAD_X * 2 - 1;
  return `<rect x="${x}" y="0.5" width="${w}" height="${cardH - 1}" rx="14" fill="${t.cardBg}" stroke="${t.cardBorder}" stroke-width="1"/>`;
}

function starIcon(x, y, color) {
  return `<path transform="translate(${x},${y}) scale(0.76)" d="M8 .6l2.18 4.42 4.88.71-3.53 3.44.83 4.86L8 11.73l-4.36 2.3.83-4.86L.94 5.73l4.88-.71L8 .6z" fill="${color}"/>`;
}

function forkIcon(x, y, color) {
  return `<g transform="translate(${x},${y}) scale(0.75)" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <circle cx="4" cy="3.2" r="1.7"/>
    <circle cx="12" cy="3.2" r="1.7"/>
    <circle cx="8" cy="12.8" r="1.7"/>
    <path d="M4 5v1.6c0 1.4 1 2.2 4 2.4m4-4v1.6c0 1.4-1 2.2-4 2.4v2.1"/>
  </g>`;
}

// Smoothly appearing motion particle (opacity=0 before begin so zero stray dots at 0,0!)
function flowParticle(pathId, r, fill, dur, begin, maxOpacity = 0.85) {
  return `<circle r="${r}" fill="${fill}" opacity="0">
      <animateMotion dur="${dur}" begin="${begin}" repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.2 1">
        <mpath href="#${pathId}"/>
      </animateMotion>
      <animate attributeName="opacity" values="0;${maxOpacity};${maxOpacity};0" keyTimes="0;0.14;0.86;1" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>
    </circle>`;
}

// ---------------------------------------------------------------------------
// 4. Hero Banner (860 x 238, visible card 848 x 238, no bottom gutter so nav sits cleanly below)
// ---------------------------------------------------------------------------
function renderHero(stats, themeName) {
  const t = THEMES[themeName];
  const W = FULL_W;
  const cardH = 238;
  const H = cardH + 6;

  const styles = `
    @keyframes pulseRing {
      0% { transform: scale(1); opacity: 0.55; }
      75% { transform: scale(2.4); opacity: 0; }
      100% { transform: scale(2.4); opacity: 0; }
    }
    @keyframes softFade {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .pulse-ring {
      transform-box: fill-box;
      transform-origin: center;
      animation: pulseRing 3s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    .fade-1 { animation: softFade 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .fade-2 { animation: softFade 0.55s 0.08s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .fade-3 { animation: softFade 0.55s 0.16s cubic-bezier(0.22, 1, 0.36, 1) both; }
  `;

  // Right topology inside x=532..834, y=20..218 (198px tall)
  // Title at y=38; 4 nodes cleanly spaced from y=56..196 (12px gap below title!)
  const nodes = [
    { label: "AI Gateways", y: 65, dur: "4.4s", begin: "0.2s", path: "M 646 65 C 690 65, 704 126, 740 126" },
    { label: "Coding Agents", y: 105, dur: "5.0s", begin: "1.2s", path: "M 646 105 C 686 105, 706 126, 740 126" },
    { label: "Design & GPU", y: 145, dur: "4.7s", begin: "0.6s", path: "M 646 145 C 686 145, 706 126, 740 126" },
    { label: "Native & Edge", y: 185, dur: "5.4s", begin: "1.9s", path: "M 646 185 C 690 185, 704 126, 740 126" },
  ];

  const metrics = [
    { val: fmtNum(stats.totalStars), label: "Total stars" },
    { val: fmtNum(stats.totalContributions), label: "Contributions / yr" },
    { val: fmtNum(stats.totalForks), label: "Total forks" },
    { val: fmtNum(stats.totalRepos), label: "Public repos" },
  ];

  const metricSvg = metrics
    .map((m, idx) => {
      const mx = 36 + idx * 119;
      return `
      <g transform="translate(${mx}, 182)">
        <text x="0" y="0" class="mono" font-size="16" font-weight="600" fill="${t.textPrimary}">${esc(m.val)}</text>
        <text x="0" y="18" class="sans" font-size="11.5" font-weight="400" fill="${t.textMuted}">${esc(m.label)}</text>
      </g>`;
    })
    .join("");

  const topoSvg = `
    <rect x="532" y="20" width="302" height="198" rx="11" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
    <text x="550" y="38" class="mono" font-size="9.5" font-weight="600" letter-spacing="0.06em" fill="${t.textSubtle}">ARCHITECTURE FOCUS</text>
    ${nodes
      .map(
        (n, i) => `
      <path id="hero-p-${i}" d="${n.path}" stroke="${t.flowStroke}" stroke-width="1.2" fill="none"/>
      ${flowParticle(`hero-p-${i}`, 2.4, t.flowPulse, n.dur, n.begin, 0.85)}
      <g transform="translate(548, ${n.y - 12})">
        <rect x="0" y="0" width="98" height="24" rx="6" fill="${t.cardBg}" stroke="${t.innerBorder}" stroke-width="1"/>
        <text x="49" y="15.5" text-anchor="middle" class="sans" font-size="10.5" font-weight="500" fill="${t.textSecondary}">${esc(n.label)}</text>
      </g>`
      )
      .join("")}
    <g transform="translate(740, 106)">
      <rect x="0" y="0" width="76" height="40" rx="9" fill="${t.cardBg}" stroke="${t.cardBorder}" stroke-width="1"/>
      <circle cx="14" cy="20" r="3" fill="${t.success}"/>
      <text x="23" y="24" class="mono" font-size="11.5" font-weight="600" fill="${t.textPrimary}">kittors</text>
    </g>
    <text x="778" y="162" text-anchor="middle" class="mono" font-size="9.5" fill="${t.textSubtle}">4 core domains</text>
  `;

  const body = `
    ${cardSurface(W, cardH, t)}

    <!-- Live Status Line -->
    <g class="fade-1">
      <circle cx="41" cy="39" r="3.5" fill="${t.success}" class="pulse-ring"/>
      <circle cx="41" cy="39" r="3.5" fill="${t.success}"/>
      <text x="53" y="43" class="sans" font-size="12" font-weight="500" fill="${t.textMuted}">Shipping AI infrastructure &amp; native tools  ·  Hefei, China</text>
    </g>

    <!-- Name & Bio -->
    <g class="fade-2">
      <text x="36" y="86" class="sans" font-size="33" font-weight="700" letter-spacing="-0.03em" fill="${t.textPrimary}">${esc(stats.name)}</text>
      <text x="76" y="86" class="mono" font-size="16" font-weight="400" fill="${t.textMuted}">@${esc(stats.login)}</text>
      <text x="36" y="116" class="sans" font-size="14" font-weight="400" fill="${t.textSecondary}">Independent systems and AI infrastructure engineer.</text>
      <text x="36" y="137" class="sans" font-size="14" font-weight="400" fill="${t.textSecondary}">Building self-hosted LLM gateways, coding agents, and calm native UI.</text>
    </g>

    <!-- Subtle Divider & Live Metrics -->
    <line x1="36" y1="159" x2="504" y2="159" stroke="${t.divider}" stroke-width="1"/>
    <g class="fade-3">
      ${metricSvg}
    </g>

    <!-- Right Topology Diagram -->
    ${topoSvg}
  `;

  return svgShell(W, H, `${stats.name} (@${stats.login}) GitHub Profile`, styles, body);
}

// ---------------------------------------------------------------------------
// 5. Flagship Card: CliRelay (860 x 244, visible 848 x 232 + 12px bottom gutter)
// ---------------------------------------------------------------------------
function renderCliRelayFlagship(stats, themeName) {
  const t = THEMES[themeName];
  const W = FULL_W;
  const cardH = 232;
  const H = cardH + GUTTER_BOTTOM;
  const m = repoMeta(stats, "CliRelay", { stars: 1072, forks: 140, lang: "Go" });

  const styles = `
    @keyframes haloPulse {
      0%, 100% { opacity: 0.16; transform: scale(1); }
      50% { opacity: 0.42; transform: scale(1.03); }
    }
    .hub-halo {
      transform-box: fill-box;
      transform-origin: center;
      animation: haloPulse 3.6s ease-in-out infinite;
    }
  `;

  // Hand-balanced 3-line description (strictly inside x=36..482)
  const descLines = [
    "Self-hosted AI gateway for coding CLIs. Route Claude Code,",
    "Codex, Gemini CLI, and OpenAI-compatible clients through one",
    "endpoint with multi-tenant quotas, logs, and auto-failover.",
  ];

  const inPaths = [
    { label: "Claude", y: 68, d: "M 596 68 C 624 68, 630 116, 654 116", dur: "3.4s", begin: "0.1s" },
    { label: "Codex", y: 116, d: "M 596 116 L 654 116", dur: "3.0s", begin: "0.9s" },
    { label: "Gemini", y: 164, d: "M 596 164 C 624 164, 630 116, 654 116", dur: "3.6s", begin: "1.7s" },
  ];
  const outPaths = [
    { label: "Pool", sub: "Failover", y: 88, d: "M 728 116 C 748 116, 750 88, 766 88", dur: "3.2s", begin: "0.5s" },
    { label: "Quotas", sub: "Logs", y: 144, d: "M 728 116 C 748 116, 750 144, 766 144", dur: "3.5s", begin: "1.4s" },
  ];

  const starsText = fmtNum(m.stars);
  const forksText = fmtNum(m.forks);

  const body = `
    ${cardSurface(W, cardH, t)}

    <!-- Header Eyebrow & Live Counters -->
    <text x="36" y="37" class="mono" font-size="10.5" font-weight="600" letter-spacing="0.08em" fill="${t.textMuted}">FLAGSHIP  ·  MOST POPULAR</text>

    <g transform="translate(338, 25)">
      ${starIcon(0, 1, t.star)}
      <text x="15" y="11" class="mono" font-size="12.5" font-weight="600" fill="${t.textPrimary}">${esc(starsText)}</text>
      ${forkIcon(68, 1, t.textMuted)}
      <text x="82" y="11" class="mono" font-size="12.5" font-weight="500" fill="${t.textSecondary}">${esc(forksText)}</text>
      <circle cx="122" cy="7" r="4" fill="${m.langColor}"/>
      <text x="131" y="11" class="sans" font-size="12" font-weight="500" fill="${t.textSecondary}">${esc(m.lang)}</text>
    </g>

    <!-- Title & Description -->
    <text x="36" y="74" class="sans" font-size="27" font-weight="700" letter-spacing="-0.025em" fill="${t.textPrimary}">CliRelay</text>
    <text x="152" y="74" class="sans" font-size="13.5" font-weight="400" fill="${t.textMuted}">Unified AI Gateway</text>

    ${descLines
      .map(
        (line, i) =>
          `<text x="36" y="${102 + i * 20.5}" class="sans" font-size="13.2" fill="${t.textSecondary}">${esc(line)}</text>`
      )
      .join("")}

    <!-- Highlights Footer -->
    <line x1="36" y1="176" x2="486" y2="176" stroke="${t.divider}" stroke-width="1"/>
    <text x="36" y="200" class="mono" font-size="11" fill="${t.textMuted}">OpenAI / Claude / Gemini  ·  Multi-tenant Console  ·  Updated ${esc(m.pushed)}</text>

    <!-- Right Routing Diagram -->
    <rect x="512" y="20" width="322" height="192" rx="11" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
    <text x="530" y="40" class="mono" font-size="9.5" font-weight="600" letter-spacing="0.06em" fill="${t.textSubtle}">LIVE REQUEST ROUTING</text>

    ${inPaths
      .map(
        (p, idx) => `
      <path id="cr-in-${idx}" d="${p.d}" stroke="${t.flowStroke}" stroke-width="1.25" fill="none"/>
      ${flowParticle(`cr-in-${idx}`, 2.4, t.flowPulse, p.dur, p.begin, 0.88)}
      <rect x="530" y="${p.y - 12}" width="66" height="24" rx="6" fill="${t.cardBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <text x="563" y="${p.y + 4}" text-anchor="middle" class="sans" font-size="10.5" font-weight="500" fill="${t.textSecondary}">${esc(p.label)}</text>`
      )
      .join("")}

    ${outPaths
      .map(
        (p, idx) => `
      <path id="cr-out-${idx}" d="${p.d}" stroke="${t.flowStroke}" stroke-width="1.25" fill="none"/>
      ${flowParticle(`cr-out-${idx}`, 2.3, t.success, p.dur, p.begin, 0.92)}
      <rect x="766" y="${p.y - 16}" width="52" height="32" rx="7" fill="${t.cardBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <text x="792" y="${p.y - 1}" text-anchor="middle" class="sans" font-size="10" font-weight="600" fill="${t.textPrimary}">${esc(p.label)}</text>
      <text x="792" y="${p.y + 11}" text-anchor="middle" class="mono" font-size="8.5" fill="${t.textMuted}">${esc(p.sub)}</text>`
      )
      .join("")}

    <!-- Central CliRelay Hub -->
    <rect x="650" y="92" width="82" height="48" rx="11" fill="none" stroke="${t.inkSoft}" stroke-width="1.5" class="hub-halo"/>
    <rect x="654" y="96" width="74" height="40" rx="9" fill="${t.cardBg}" stroke="${t.cardBorder}" stroke-width="1.2"/>
    <text x="691" y="114" text-anchor="middle" class="sans" font-size="11.5" font-weight="700" fill="${t.textPrimary}">CliRelay</text>
    <text x="691" y="127" text-anchor="middle" class="mono" font-size="8.5" fill="${t.success}">1 endpoint</text>
  `;

  return svgShell(W, H, `CliRelay Flagship Project (${starsText} stars)`, styles, body);
}

// ---------------------------------------------------------------------------
// 6. Popular Project Twin Cards (430 x 204, visible 418 x 192 + 12px gutter)
// ---------------------------------------------------------------------------
function renderPopularCard(stats, config, themeName) {
  const t = THEMES[themeName];
  const W = HALF_W;
  const cardH = 192;
  const H = cardH + GUTTER_BOTTOM;
  const m = repoMeta(stats, config.repo, config.fallback);

  let motionStyles = "";
  let stripSvg = "";
  const stripX = 28;
  const stripW = 374;
  const stripRightText = 390;

  if (config.motion === "sync") {
    motionStyles = `
      @keyframes syncMove {
        0% { transform: translateX(0px); opacity: 0.3; }
        18% { opacity: 0.95; }
        50% { transform: translateX(84px); opacity: 0.95; }
        82% { opacity: 0.95; }
        100% { transform: translateX(0px); opacity: 0.3; }
      }
      .sync-dot { animation: syncMove 3.8s cubic-bezier(0.45, 0, 0.55, 1) infinite; }
    `;
    stripSvg = `
      <rect x="${stripX}" y="142" width="${stripW}" height="30" rx="8" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <text x="40" y="161" class="mono" font-size="10" fill="${t.textSecondary}">Desktop</text>
      <line x1="92" y1="157" x2="180" y2="157" stroke="${t.flowStroke}" stroke-width="1.2" stroke-dasharray="2 3"/>
      <circle cx="94" cy="157" r="2.6" fill="${t.flowPulse}" class="sync-dot"/>
      <text x="190" y="161" class="mono" font-size="10" fill="${t.textSecondary}">Mobile</text>
      <text x="${stripRightText}" y="161" text-anchor="end" class="mono" font-size="10" fill="${t.textMuted}">${esc(config.footerTag)}</text>
    `;
  } else if (config.motion === "stream") {
    motionStyles = `
      @keyframes streamPulse {
        0%, 100% { opacity: 0.28; }
        50% { opacity: 0.95; }
      }
      .st-1 { animation: streamPulse 2.2s 0.0s ease-in-out infinite; }
      .st-2 { animation: streamPulse 2.2s 0.4s ease-in-out infinite; }
      .st-3 { animation: streamPulse 2.2s 0.8s ease-in-out infinite; }
      .st-4 { animation: streamPulse 2.2s 1.2s ease-in-out infinite; }
    `;
    stripSvg = `
      <rect x="${stripX}" y="142" width="${stripW}" height="30" rx="8" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <text x="40" y="161" class="mono" font-size="10" fill="${t.textSecondary}">stream</text>
      <rect x="86" y="154.5" width="24" height="5" rx="2.5" fill="${t.flowPulse}" class="st-1"/>
      <rect x="115" y="154.5" width="38" height="5" rx="2.5" fill="${t.flowPulse}" class="st-2"/>
      <rect x="158" y="154.5" width="20" height="5" rx="2.5" fill="${t.flowPulse}" class="st-3"/>
      <rect x="183" y="154.5" width="30" height="5" rx="2.5" fill="${t.success}" class="st-4"/>
      <text x="${stripRightText}" y="161" text-anchor="end" class="mono" font-size="10" fill="${t.textMuted}">${esc(config.footerTag)}</text>
    `;
  } else if (config.motion === "bars") {
    motionStyles = `
      @keyframes barBreath {
        0%, 100% { transform: scaleY(0.45); opacity: 0.5; }
        50% { transform: scaleY(1); opacity: 0.95; }
      }
      .b-bar { transform-box: fill-box; transform-origin: bottom; }
      .b1 { animation: barBreath 2.4s 0.0s ease-in-out infinite; }
      .b2 { animation: barBreath 2.4s 0.3s ease-in-out infinite; }
      .b3 { animation: barBreath 2.4s 0.6s ease-in-out infinite; }
      .b4 { animation: barBreath 2.4s 0.9s ease-in-out infinite; }
      .b5 { animation: barBreath 2.4s 1.2s ease-in-out infinite; }
      .b6 { animation: barBreath 2.4s 1.5s ease-in-out infinite; }
      .b7 { animation: barBreath 2.4s 1.8s ease-in-out infinite; }
    `;
    const heights = [9, 14, 11, 16, 12, 15, 10];
    const bars = heights
      .map(
        (bh, i) =>
          `<rect x="${94 + i * 9}" y="${164 - bh}" width="5" height="${bh}" rx="2" fill="${i === 3 ? t.success : t.flowPulse}" class="b-bar b${i + 1}"/>`
      )
      .join("");
    stripSvg = `
      <rect x="${stripX}" y="142" width="${stripW}" height="30" rx="8" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <text x="40" y="161" class="mono" font-size="10" fill="${t.textSecondary}">metrics</text>
      ${bars}
      <text x="${stripRightText}" y="161" text-anchor="end" class="mono" font-size="10" fill="${t.textMuted}">${esc(config.footerTag)}</text>
    `;
  } else {
    motionStyles = `
      @keyframes waveEmit {
        0% { transform: scale(0.75); opacity: 0.7; }
        100% { transform: scale(1.75); opacity: 0; }
      }
      .wave-r { transform-box: fill-box; transform-origin: center; }
      .w1 { animation: waveEmit 2.6s 0s ease-out infinite; }
      .w2 { animation: waveEmit 2.6s 1.3s ease-out infinite; }
    `;
    stripSvg = `
      <rect x="${stripX}" y="142" width="${stripW}" height="30" rx="8" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <circle cx="46" cy="157" r="6" stroke="${t.success}" stroke-width="1.2" fill="none" class="wave-r w1"/>
      <circle cx="46" cy="157" r="6" stroke="${t.success}" stroke-width="1.2" fill="none" class="wave-r w2"/>
      <circle cx="46" cy="157" r="2.8" fill="${t.success}"/>
      <text x="60" y="161" class="mono" font-size="10" fill="${t.textSecondary}">always-on gateway</text>
      <text x="${stripRightText}" y="161" text-anchor="end" class="mono" font-size="10" fill="${t.textMuted}">${esc(config.footerTag)}</text>
    `;
  }

  const starStr = fmtNum(m.stars);
  const forkStr = fmtNum(m.forks);
  const rightEdge = 402;
  const forkX = rightEdge - measureText(forkStr, 12, true);
  const forkIconX = forkX - 14;
  const starX = forkIconX - 12 - measureText(starStr, 12, true);
  const starIconX = starX - 14;

  const body = `
    ${cardSurface(W, cardH, t)}

    <!-- Top Language & Stats Row -->
    <circle cx="33" cy="30" r="4" fill="${m.langColor}"/>
    <text x="43" y="34" class="sans" font-size="11.5" font-weight="500" fill="${t.textMuted}">${esc(m.lang)}  ·  ${esc(config.role)}</text>

    ${starIcon(starIconX, 24, t.star)}
    <text x="${starX}" y="34" class="mono" font-size="12" font-weight="600" fill="${t.textPrimary}">${esc(starStr)}</text>
    ${forkIcon(forkIconX, 24, t.textMuted)}
    <text x="${forkX}" y="34" class="mono" font-size="12" font-weight="500" fill="${t.textSecondary}">${esc(forkStr)}</text>

    <!-- Repo Name -->
    <text x="28" y="63" class="sans" font-size="19" font-weight="700" letter-spacing="-0.02em" fill="${t.textPrimary}">${esc(config.title)}</text>

    <!-- Balanced 3-Line Description (strictly inside x=28..396) -->
    ${config.lines
      .map(
        (line, i) =>
          `<text x="28" y="${87 + i * 19}" class="sans" font-size="12.6" fill="${t.textSecondary}">${esc(line)}</text>`
      )
      .join("")}

    <!-- Semantic Micro-Motion Strip -->
    ${stripSvg}
  `;

  return svgShell(W, H, `${config.title} (${starStr} stars)`, motionStyles, body);
}

// ---------------------------------------------------------------------------
// 7. Satin Spotlight Banner (860 x 228, visible 848 x 216 + 12px bottom gutter)
// ---------------------------------------------------------------------------
function renderSatinSpotlight(stats, themeName) {
  const t = THEMES[themeName];
  const W = FULL_W;
  const cardH = 216;
  const H = cardH + GUTTER_BOTTOM;
  const m = repoMeta(stats, "Satin", { stars: 2, lang: "JavaScript" });

  const styles = `
    @keyframes pillSlide {
      0%, 18% { transform: translateX(0px); }
      45%, 68% { transform: translateX(52px); }
      95%, 100% { transform: translateX(0px); }
    }
    @keyframes rangeSweep {
      0%, 15% { transform: translateX(0px); }
      50%, 65% { transform: translateX(72px); }
      100% { transform: translateX(0px); }
    }
    .satin-seg { animation: pillSlide 5.2s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .satin-knob { animation: rangeSweep 5.2s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
  `;

  // Balanced 3-line description well within x=36..482
  const descLines = [
    "Smooth, lustrous, and never loud. A zero-dependency Web UI",
    "system with 69 contracts, 9 framework bindings, 148 Solar",
    "icons, and an anti-AI-slop auditor paired with Go GPU kits.",
  ];

  const statBadge = m.stars >= 5 ? `★ ${fmtNum(m.stars)}  ·  ${m.pushed}` : `Updated ${m.pushed}`;

  const body = `
    ${cardSurface(W, cardH, t)}

    <text x="36" y="36" class="mono" font-size="10.5" font-weight="600" letter-spacing="0.08em" fill="${t.textMuted}">RECENTLY SHIPPED  ·  DESIGN SYSTEM</text>
    <text x="486" y="36" text-anchor="end" class="mono" font-size="11.5" fill="${t.textMuted}">${esc(statBadge)}</text>

    <text x="36" y="72" class="sans" font-size="26" font-weight="700" letter-spacing="-0.025em" fill="${t.textPrimary}">Satin</text>
    <text x="108" y="72" class="sans" font-size="13.5" fill="${t.textMuted}">Restraint-first UI &amp; Go GPU ecosystem</text>

    ${descLines
      .map(
        (line, i) =>
          `<text x="36" y="${100 + i * 20}" class="sans" font-size="13.2" fill="${t.textSecondary}">${esc(line)}</text>`
      )
      .join("")}

    <line x1="36" y1="168" x2="486" y2="168" stroke="${t.divider}" stroke-width="1"/>
    <text x="36" y="191" class="mono" font-size="11" fill="${t.textMuted}">Web: Satin  ·  Go GPU: satin-mygo (zero CGO)  ·  App: openEggle</text>

    <!-- Right Satin Craft Interactive Preview -->
    <rect x="512" y="20" width="322" height="176" rx="11" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
    <text x="530" y="40" class="mono" font-size="9.5" font-weight="600" letter-spacing="0.06em" fill="${t.textSubtle}">SATIN SURFACE &amp; MOTION</text>

    <!-- Dual Mini Theme Swatches (calibrated for both light and dark balance) -->
    <rect x="530" y="52" width="138" height="46" rx="8" fill="${t.swatchLightBg}" stroke="${t.swatchLightBorder}" stroke-width="1"/>
    <circle cx="546" cy="69" r="4" fill="#1d1d1f"/>
    <rect x="556" y="66" width="50" height="5" rx="2.5" fill="#1d1d1f" opacity="0.82"/>
    <rect x="556" y="77" width="80" height="4" rx="2" fill="#6e6e73" opacity="0.45"/>
    <text x="656" y="71" text-anchor="end" class="mono" font-size="9" font-weight="500" fill="#52525b">Light</text>

    <rect x="678" y="52" width="138" height="46" rx="8" fill="${t.swatchDarkBg}" stroke="${t.swatchDarkBorder}" stroke-width="1"/>
    <circle cx="694" cy="69" r="4" fill="#f5f5f7"/>
    <rect x="704" y="66" width="50" height="5" rx="2.5" fill="#f5f5f7" opacity="0.85"/>
    <rect x="704" y="77" width="80" height="4" rx="2" fill="#9a9ea8" opacity="0.5"/>
    <text x="804" y="71" text-anchor="end" class="mono" font-size="9" font-weight="500" fill="${t.swatchDarkLabel}">Dark</text>

    <!-- Smooth Segmented Control + Slider Micro-Motion -->
    <rect x="530" y="112" width="110" height="28" rx="7" fill="${t.trackBg}"/>
    <rect x="533" y="115" width="52" height="22" rx="5" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="0.8" class="satin-seg"/>
    <text x="559" y="129.5" text-anchor="middle" class="sans" font-size="10" font-weight="600" fill="${t.textPrimary}">Web</text>
    <text x="611" y="129.5" text-anchor="middle" class="sans" font-size="10" font-weight="500" fill="${t.textMuted}">MyGo</text>

    <rect x="656" y="124" width="160" height="4" rx="2" fill="${t.trackBg}"/>
    <g class="satin-knob">
      <rect x="656" y="124" width="54" height="4" rx="2" fill="${t.satinAccent}" opacity="0.72"/>
      <circle cx="710" cy="126" r="6" fill="${t.satinAccent}"/>
      <circle cx="710" cy="126" r="2.2" fill="${t.satinThumb}"/>
    </g>

    <text x="530" y="176" class="mono" font-size="9.8" fill="${t.textMuted}">0 deps  ·  69 contracts  ·  60fps compositor</text>
  `;

  return svgShell(W, H, "Satin Design System & Native Go GPU Ecosystem", styles, body);
}

// ---------------------------------------------------------------------------
// 8. Recently Shipped Compact Cards (430 x 162, visible 418 x 150 + 12px gutter)
//    Uniform 2-line descriptions across all 6 cards for crisp balance & zero orphans
// ---------------------------------------------------------------------------
function renderRecentCard(stats, config, themeName) {
  const t = THEMES[themeName];
  const W = HALF_W;
  const cardH = 150;
  const H = cardH + GUTTER_BOTTOM;
  const m = repoMeta(stats, config.repo, config.fallback);

  const showStars = m.stars >= 5;
  const rightLabel = showStars ? fmtNum(m.stars) : m.pushed;

  const styles = config.pulse
    ? `
      @keyframes liveDot {
        0%, 100% { opacity: 0.45; }
        50% { opacity: 1; }
      }
      .live-dot { animation: liveDot 2.8s ease-in-out infinite; }
    `
    : "";

  const rightMetaSvg = showStars
    ? `${starIcon(402 - measureText(rightLabel, 12, true) - 14, 21, t.star)}
       <text x="402" y="31" text-anchor="end" class="mono" font-size="12" font-weight="600" fill="${t.textPrimary}">${esc(rightLabel)}</text>`
    : `<text x="402" y="31" text-anchor="end" class="mono" font-size="11" fill="${t.textMuted}">${esc(rightLabel)}</text>`;

  const dotColor = config.pulse ? t.success : t.textSubtle;
  const dotClass = config.pulse ? ' class="live-dot"' : ' opacity="0.65"';

  const body = `
    ${cardSurface(W, cardH, t)}

    <!-- Category & Date/Stars -->
    <circle cx="33" cy="27" r="3.8" fill="${m.langColor}"/>
    <text x="43" y="31" class="sans" font-size="11.5" font-weight="500" fill="${t.textMuted}">${esc(m.lang)}  ·  ${esc(config.category)}</text>
    ${rightMetaSvg}

    <!-- Repo Title -->
    <text x="28" y="59" class="sans" font-size="17.5" font-weight="700" letter-spacing="-0.02em" fill="${t.textPrimary}">${esc(config.title)}</text>

    <!-- Uniform 2-Line Description -->
    ${config.lines
      .map(
        (line, i) =>
          `<text x="28" y="${82 + i * 19}" class="sans" font-size="12.5" fill="${t.textSecondary}">${esc(line)}</text>`
      )
      .join("")}

    <!-- Unified Footer Line with Consistent Left Dot Alignment -->
    <line x1="28" y1="118" x2="402" y2="118" stroke="${t.divider}" stroke-width="1"/>
    <circle cx="32" cy="133" r="2.7" fill="${dotColor}"${dotClass}/>
    <text x="42" y="136.5" class="mono" font-size="10.5" fill="${t.textMuted}">${esc(config.footer)}</text>
  `;

  return svgShell(W, H, `${config.title}: ${config.category}`, styles, body);
}

// ---------------------------------------------------------------------------
// 9. Engineering Capabilities Matrix (860 x 248, visible 848 x 248)
// ---------------------------------------------------------------------------
function renderCapabilities(themeName) {
  const t = THEMES[themeName];
  const W = FULL_W;
  const cardH = 248;
  const H = cardH;

  // Inner 2x2 grid inside x=28..832 (width=804): 394 + 16 + 394 = 804, row gap = 16
  const pillars = [
    {
      num: "01",
      title: "AI Infrastructure & Gateways",
      line1: "Multi-tenant LLM gateways, protocol translation,",
      line2: "spend quotas, automatic failover & Chrome CDP.",
      stack: "Go  ·  TypeScript  ·  OpenAI / Claude / Gemini APIs",
      x: 28,
      y: 22,
    },
    {
      num: "02",
      title: "Coding Agents & IDE Tooling",
      line1: "Cross-device coding agents, MCP memory layers,",
      line2: "real-time telemetry & macOS runtime guards.",
      stack: "Electron  ·  React Native  ·  MCP  ·  Antigravity",
      x: 438,
      y: 22,
    },
    {
      num: "03",
      title: "Design Systems & Native UI",
      line1: "Restraint-first token architecture, 60fps motion,",
      line2: "zero-CGO Go GPU UI kits & native macOS apps.",
      stack: "Satin UI  ·  MyGo GPU  ·  Swift  ·  W3C DTCG",
      x: 28,
      y: 132,
    },
    {
      num: "04",
      title: "Systems, Edge & Hardware",
      line1: "Serverless Workers routing, always-on Android",
      line2: "hotspot daemons, 5G AT consoles & Go TUIs.",
      stack: "Cloudflare Workers  ·  Kotlin  ·  Docker  ·  Linux",
      x: 438,
      y: 132,
    },
  ];

  const cards = pillars
    .map(
      (p) => `
    <g transform="translate(${p.x}, ${p.y})">
      <rect x="0" y="0" width="394" height="94" rx="10" fill="${t.innerBg}" stroke="${t.innerBorder}" stroke-width="1"/>
      <text x="16" y="24" class="mono" font-size="10.5" font-weight="600" fill="${t.textSubtle}">${p.num}</text>
      <text x="38" y="24" class="sans" font-size="13.5" font-weight="600" fill="${t.textPrimary}">${esc(p.title)}</text>
      <text x="16" y="45" class="sans" font-size="12" fill="${t.textSecondary}">${esc(p.line1)}</text>
      <text x="16" y="61" class="sans" font-size="12" fill="${t.textSecondary}">${esc(p.line2)}</text>
      <text x="16" y="81" class="mono" font-size="10.5" fill="${t.textMuted}">${esc(p.stack)}</text>
    </g>`
    )
    .join("");

  const body = `
    ${cardSurface(W, cardH, t)}
    ${cards}
  `;

  return svgShell(W, H, "Engineering Capabilities", "", body);
}

// ---------------------------------------------------------------------------
// 10. Live Activity & Language Distribution (860 x 248, visible 848 x 248)
// ---------------------------------------------------------------------------
function renderActivity(stats, themeName) {
  const t = THEMES[themeName];
  const W = FULL_W;
  const cardH = 248;
  const H = cardH;

  const chartLeft = 36;
  const chartRight = 824;
  const chartTop = 64;
  const chartBottom = 136;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  const weeks = stats.weeks.length ? stats.weeks : [{ firstDay: "2026-01-01", total: 0 }];
  const maxVal = Math.max(stats.peakWeek, 1);

  const pts = weeks.map((w, i) => {
    const ratioX = weeks.length > 1 ? i / (weeks.length - 1) : 0;
    const ratioY = Math.min(w.total / maxVal, 1);
    const x = chartLeft + ratioX * chartW;
    const y = chartBottom - ratioY * (chartH - 6) - 2;
    return { x, y, firstDay: w.firstDay, total: w.total };
  });

  let linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    linePath += ` C ${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  const lastPt = pts[pts.length - 1];
  const areaPath = `${linePath} L ${chartRight} ${chartBottom} L ${chartLeft} ${chartBottom} Z`;

  const monthMarks = [];
  let lastMonth = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = new Date(pts[i].firstDay);
    if (Number.isNaN(d.getTime())) continue;
    const m = d.getUTCMonth();
    if (m !== lastMonth && (i === 0 || pts[i].x - (monthMarks.at(-1)?.x ?? -100) > 62)) {
      monthMarks.push({ x: pts[i].x, label: MONTHS[m] });
      lastMonth = m;
    }
  }

  // Language bar segments across x=36..824 (width=788)
  const barW = chartW;
  const langs = stats.topLanguages;
  const pctSum = langs.reduce((s, l) => s + l.pct, 0) || 1;
  let curX = chartLeft;
  const barSegments = langs.map((l, idx) => {
    const segW = idx === langs.length - 1 ? chartLeft + barW - curX : Math.max(6, (l.pct / pctSum) * barW);
    const seg = `<rect x="${curX.toFixed(1)}" y="191" width="${Math.max(0, segW - (idx === langs.length - 1 ? 0 : 2.5)).toFixed(1)}" height="8" rx="3" fill="${l.color}"/>`;
    curX += segW;
    return seg;
  });

  // Adaptive justified legend layout with single <text> + <tspan dx="6"> (zero text collision!)
  const itemWidths = langs.map(
    (l) => 13 + measureText(l.name, 11.5) + 7 + measureText(`${l.pct.toFixed(1)}%`, 11, true)
  );
  const totalItemW = itemWidths.reduce((a, b) => a + b, 0);
  const gap = langs.length > 1 ? Math.max(14, (barW - totalItemW) / (langs.length - 1)) : 0;

  let lx = chartLeft;
  const legendSvg = langs
    .map((l, idx) => {
      const xPos = lx;
      lx += itemWidths[idx] + gap;
      return `
      <g transform="translate(${xPos.toFixed(1)}, 221)">
        <circle cx="4" cy="-3.5" r="3.6" fill="${l.color}"/>
        <text x="13" y="0" class="sans" font-size="11.5" font-weight="500" fill="${t.textSecondary}">${esc(l.name)}<tspan dx="6" class="mono" font-size="11" font-weight="400" fill="${t.textMuted}">${l.pct.toFixed(1)}%</tspan></text>
      </g>`;
    })
    .join("");

  const styles = `
    @keyframes drawLine {
      from { stroke-dashoffset: 1400; }
      to { stroke-dashoffset: 0; }
    }
    @keyframes fadeArea {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes endPulse {
      0% { transform: scale(1); opacity: 0.6; }
      80% { transform: scale(2.6); opacity: 0; }
      100% { transform: scale(2.6); opacity: 0; }
    }
    .spark-line {
      stroke-dasharray: 1400;
      animation: drawLine 1.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .spark-area {
      animation: fadeArea 1.1s 0.3s ease-out both;
    }
    .end-ring {
      transform-box: fill-box;
      transform-origin: center;
      animation: endPulse 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
  `;

  const gradId = `act-grad-${themeName}`;

  const body = `
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${t.areaTop}"/>
        <stop offset="100%" stop-color="${t.areaBottom}"/>
      </linearGradient>
    </defs>

    ${cardSurface(W, cardH, t)}

    <!-- Top Header -->
    <text x="36" y="36" class="sans" font-size="14" font-weight="600" fill="${t.textPrimary}">Contribution Rhythm</text>
    <text x="184" y="36" class="sans" font-size="12" fill="${t.textMuted}">Past 52 weeks</text>

    <text x="824" y="36" text-anchor="end" class="mono" font-size="12" fill="${t.textMuted}">
      <tspan font-weight="600" fill="${t.textPrimary}">${esc(fmtNum(stats.totalContributions))}</tspan> contributions  ·  peak <tspan font-weight="600" fill="${t.textPrimary}">${esc(fmtNum(stats.peakWeek))}</tspan>/wk
    </text>

    <!-- Subtle Horizontal Guides -->
    <line x1="${chartLeft}" y1="${chartTop}" x2="${chartRight}" y2="${chartTop}" stroke="${t.gridLine}" stroke-width="1"/>
    <line x1="${chartLeft}" y1="${(chartTop + chartBottom) / 2}" x2="${chartRight}" y2="${(chartTop + chartBottom) / 2}" stroke="${t.gridLine}" stroke-width="1"/>
    <line x1="${chartLeft}" y1="${chartBottom}" x2="${chartRight}" y2="${chartBottom}" stroke="${t.divider}" stroke-width="1"/>

    <!-- Smooth Area & Line -->
    <path d="${areaPath}" fill="url(#${gradId})" class="spark-area"/>
    <path d="${linePath}" stroke="${t.ink}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" class="spark-line"/>

    <!-- Active End Pulse -->
    <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="3.5" fill="${t.success}" class="end-ring"/>
    <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="3.5" fill="${t.success}"/>

    <!-- Month Axis -->
    ${monthMarks
      .map(
        (mm) =>
          `<text x="${mm.x.toFixed(1)}" y="152" class="mono" font-size="9.5" fill="${t.textSubtle}">${esc(mm.label)}</text>`
      )
      .join("")}

    <!-- Language Distribution -->
    <text x="36" y="180" class="sans" font-size="12" font-weight="600" fill="${t.textPrimary}">Primary Code Languages</text>
    <text x="824" y="180" text-anchor="end" class="mono" font-size="10.5" fill="${t.textSubtle}">Auto-synced daily  ·  ${esc(stats.generatedMonth)}</text>

    ${barSegments.join("\n    ")}
    ${legendSvg}
  `;

  return svgShell(
    W,
    H,
    `Contribution Rhythm (${fmtNum(stats.totalContributions)} contributions) and Language Distribution`,
    styles,
    body
  );
}

// ---------------------------------------------------------------------------
// 11. Card Copy (Precision-balanced lines: zero right overflow, zero orphan words)
// ---------------------------------------------------------------------------
const POPULAR_CARDS = [
  {
    file: "card-lyra",
    repo: "Lyra",
    title: "Lyra",
    role: "Cross-device Agent",
    lines: [
      "Standalone coding agent with custom model routing.",
      "Electron desktop and React Native mobile share live",
      "sessions, extended through Lyra-Plugins marketplace.",
    ],
    motion: "sync",
    footerTag: "Electron + RN",
    fallback: { stars: 49, forks: 10, lang: "TypeScript" },
  },
  {
    file: "card-deepseek",
    repo: "deepseek-web-api",
    title: "deepseek-web-api",
    role: "Local API Bridge",
    lines: [
      "Local OpenAI and Responses API proxy wrapping",
      "DeepSeek Web sessions with streaming reasoning,",
      "Chrome CDP authentication, and native tool calling.",
    ],
    motion: "stream",
    footerTag: "SSE + Chrome CDP",
    fallback: { stars: 47, forks: 12, lang: "TypeScript" },
  },
  {
    file: "card-codeproxy",
    repo: "codeProxy",
    title: "codeProxy",
    role: "Control Plane",
    lines: [
      "Official multi-tenant web console for CliRelay.",
      "Inspect live request logs, manage API keys, enforce",
      "per-key spend quotas, and track upstream health.",
    ],
    motion: "bars",
    footerTag: "CliRelay UI",
    fallback: { stars: 39, forks: 29, lang: "TypeScript" },
  },
  {
    file: "card-hotspotgate",
    repo: "HotspotGate",
    title: "HotspotGate",
    role: "Android Gateway",
    lines: [
      "Turns an idle Android phone into an always-on Wi-Fi",
      "hotspot gateway with boot auto-start, self-healing",
      "drops, traffic analytics, and a local LAN web panel.",
    ],
    motion: "wave",
    footerTag: "LAN Web Panel",
    fallback: { stars: 10, forks: 2, lang: "Kotlin" },
  },
];

const RECENT_CARDS = [
  {
    file: "card-agy-spotlight",
    repo: "agy-session-spotlight",
    title: "agy-session-spotlight",
    category: "Antigravity Plugin",
    lines: [
      "Highlights active Antigravity sessions natively and",
      "shows token, cache hit, cost, and speed on hover.",
    ],
    footer: "Zero-dep plugin  ·  Live hover telemetry",
    pulse: true,
    fallback: { lang: "JavaScript" },
  },
  {
    file: "card-agy-memory",
    repo: "agy-memory-guard",
    title: "agy-memory-guard",
    category: "Antigravity Plugin",
    lines: [
      "Real-time memory and FD leak guard for Antigravity",
      "on macOS, protecting sidecars and renderer heap.",
    ],
    footer: "macOS runtime guard  ·  FD & heap safety",
    pulse: true,
    fallback: { lang: "JavaScript" },
  },
  {
    file: "card-openeggle",
    repo: "openEggle",
    title: "openEggle",
    category: "Native GPU Desktop",
    lines: [
      "Local-first native GPU desktop asset collector built",
      "with Go, MyGo, and satin-mygo (zero WebView/CGO).",
    ],
    footer: "Metal / D3D11 / OpenGL  ·  Powered by satin-mygo",
    pulse: false,
    fallback: { lang: "Go", langColor: LANG_COLORS.Go },
  },
  {
    file: "card-narriva",
    repo: "Narriva",
    title: "Narriva",
    category: "Local AI Workbench",
    lines: [
      "Native macOS local-first document and project memory",
      "workbench linking notes, meetings, and deliverables.",
    ],
    footer: "macOS native  ·  Preview-before-write AI",
    pulse: false,
    fallback: { lang: "macOS", langColor: "#8e8e93" },
  },
  {
    file: "card-claude-usage",
    repo: "claude-usage-monitor",
    title: "claude-usage-monitor",
    category: "macOS Menu Bar",
    lines: [
      "Minimal macOS menu bar monitor for Claude Code 5h",
      "and weekly limits, reset cycles, and API spend.",
    ],
    footer: "Native Swift  ·  Real-time quota meter",
    pulse: false,
    fallback: { stars: 8, lang: "Swift" },
  },
  {
    file: "card-airpulse",
    repo: "AirPulse",
    title: "AirPulse",
    category: "5G Hardware Console",
    lines: [
      "Offline-first ZTE F50 / U30 Air 5G pocket Wi-Fi",
      "panel with live signal, band/cell lock & AT console.",
    ],
    footer: "React 19 + Vite  ·  5G band & cell lock",
    pulse: false,
    fallback: { lang: "TypeScript" },
  },
];

async function main() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  const user = await fetchGitHubData();
  const stats = processStats(user);

  const outputs = [];
  const writeAsset = (baseName, theme, svg) => {
    const filename = `${baseName}-${theme}.svg`;
    fs.writeFileSync(path.join(ASSETS_DIR, filename), svg, "utf8");
    outputs.push(filename);
  };

  for (const theme of ["light", "dark"]) {
    writeAsset("hero", theme, renderHero(stats, theme));
    writeAsset("flagship-clirelay", theme, renderCliRelayFlagship(stats, theme));
    for (const card of POPULAR_CARDS) {
      writeAsset(card.file, theme, renderPopularCard(stats, card, theme));
    }
    writeAsset("spotlight-satin", theme, renderSatinSpotlight(stats, theme));
    for (const card of RECENT_CARDS) {
      writeAsset(card.file, theme, renderRecentCard(stats, card, theme));
    }
    writeAsset("capabilities", theme, renderCapabilities(theme));
    writeAsset("activity", theme, renderActivity(stats, theme));
  }

  console.log(
    `Generated ${outputs.length} SVGs for @${stats.login} (${stats.totalStars} stars, ${stats.totalContributions} contributions/yr, ${stats.totalRepos} repos).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

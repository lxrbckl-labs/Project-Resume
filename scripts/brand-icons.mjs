#!/usr/bin/env node
/**
 * Writes packages/schema/src/render/brand-icons.ts: the logos the resume templates draw beside a
 * profile or a link (GitHub, LinkedIn, ...), with the names and web hosts each one answers to.
 *
 * The renderer has no dependencies, so the paths are copied into that file rather than imported.
 * Sources: Simple Icons (CC0) for nearly all; Font Awesome Free brands (CC BY 4.0) for the few
 * Simple Icons no longer carries. To add a logo, add a line to BRANDS and run `pnpm brand-icons`.
 */
import { writeFileSync } from "node:fs";
import * as fa from "@fortawesome/free-brands-svg-icons";
import * as si from "simple-icons";

/** [id, source, names a profile's network may be given, hosts a link may point at] */
const BRANDS = [
  ["github", "siGithub", ["github"], ["github.com", "gist.github.com", "github.io"]],
  ["gitlab", "siGitlab", ["gitlab"], ["gitlab.com"]],
  ["bitbucket", "siBitbucket", ["bitbucket"], ["bitbucket.org"]],
  ["codeberg", "siCodeberg", ["codeberg"], ["codeberg.org"]],
  ["linkedin", "faLinkedin", ["linkedin"], ["linkedin.com"]],
  ["x", "siX", ["x", "twitter", "x twitter", "twitter x"], ["x.com", "twitter.com"]],
  ["bluesky", "siBluesky", ["bluesky", "bsky"], ["bsky.app"]],
  ["mastodon", "siMastodon", ["mastodon"], ["mastodon.social", "fosstodon.org", "hachyderm.io"]],
  ["threads", "siThreads", ["threads"], ["threads.net", "threads.com"]],
  ["stackoverflow", "siStackoverflow", ["stack overflow"], ["stackoverflow.com"]],
  ["stackexchange", "siStackexchange", ["stack exchange"], ["stackexchange.com"]],
  ["medium", "siMedium", ["medium"], ["medium.com"]],
  ["devto", "siDevdotto", ["dev", "dev to", "dev community"], ["dev.to"]],
  ["hashnode", "siHashnode", ["hashnode"], ["hashnode.com", "hashnode.dev"]],
  ["substack", "siSubstack", ["substack"], ["substack.com"]],
  ["youtube", "siYoutube", ["youtube"], ["youtube.com", "youtu.be"]],
  ["twitch", "siTwitch", ["twitch"], ["twitch.tv"]],
  ["discord", "siDiscord", ["discord"], ["discord.com", "discord.gg"]],
  ["slack", "faSlack", ["slack"], ["slack.com"]],
  ["telegram", "siTelegram", ["telegram"], ["t.me", "telegram.me"]],
  ["whatsapp", "siWhatsapp", ["whatsapp"], ["wa.me", "whatsapp.com"]],
  ["signal", "siSignal", ["signal"], ["signal.me"]],
  ["reddit", "siReddit", ["reddit"], ["reddit.com"]],
  ["hackernews", "siYcombinator", ["hacker news", "hn", "y combinator"], ["news.ycombinator.com"]],
  ["instagram", "siInstagram", ["instagram"], ["instagram.com"]],
  ["facebook", "siFacebook", ["facebook"], ["facebook.com", "fb.com"]],
  ["tiktok", "siTiktok", ["tiktok"], ["tiktok.com"]],
  ["pinterest", "siPinterest", ["pinterest"], ["pinterest.com"]],
  ["npm", "siNpm", ["npm"], ["npmjs.com"]],
  ["pypi", "siPypi", ["pypi"], ["pypi.org"]],
  ["rubygems", "siRubygems", ["rubygems"], ["rubygems.org"]],
  ["docker", "siDocker", ["docker", "docker hub"], ["hub.docker.com", "docker.com"]],
  ["kaggle", "siKaggle", ["kaggle"], ["kaggle.com"]],
  ["huggingface", "siHuggingface", ["hugging face"], ["huggingface.co"]],
  ["leetcode", "siLeetcode", ["leetcode"], ["leetcode.com"]],
  ["hackerrank", "siHackerrank", ["hackerrank"], ["hackerrank.com"]],
  ["codeforces", "siCodeforces", ["codeforces"], ["codeforces.com"]],
  ["codewars", "siCodewars", ["codewars"], ["codewars.com"]],
  ["exercism", "siExercism", ["exercism"], ["exercism.org"]],
  ["topcoder", "siTopcoder", ["topcoder"], ["topcoder.com"]],
  ["codepen", "faCodepen", ["codepen"], ["codepen.io"]],
  ["codesandbox", "siCodesandbox", ["codesandbox"], ["codesandbox.io"]],
  ["replit", "siReplit", ["replit"], ["replit.com"]],
  ["dribbble", "siDribbble", ["dribbble"], ["dribbble.com"]],
  ["behance", "siBehance", ["behance"], ["behance.net"]],
  ["figma", "siFigma", ["figma"], ["figma.com"]],
  ["producthunt", "siProducthunt", ["product hunt"], ["producthunt.com"]],
  ["orcid", "siOrcid", ["orcid"], ["orcid.org"]],
  ["googlescholar", "siGooglescholar", ["google scholar", "scholar"], ["scholar.google.com"]],
  ["researchgate", "siResearchgate", ["researchgate"], ["researchgate.net"]],
  ["credly", "siCredly", ["credly"], ["credly.com"]],
  ["coursera", "siCoursera", ["coursera"], ["coursera.org"]],
  ["freecodecamp", "siFreecodecamp", ["freecodecamp"], ["freecodecamp.org"]],
  ["hackerone", "siHackerone", ["hackerone"], ["hackerone.com"]],
  ["tryhackme", "siTryhackme", ["tryhackme"], ["tryhackme.com"]],
  ["hackthebox", "siHackthebox", ["hack the box", "hackthebox"], ["hackthebox.com"]],
  ["upwork", "siUpwork", ["upwork"], ["upwork.com"]],
  ["fiverr", "siFiverr", ["fiverr"], ["fiverr.com"]],
  ["wellfound", "siWellfound", ["wellfound", "angellist"], ["wellfound.com", "angel.co"]],
  ["polywork", "siPolywork", ["polywork"], ["polywork.com"]],
  ["peerlist", "siPeerlist", ["peerlist"], ["peerlist.io"]],
  ["xing", "siXing", ["xing"], ["xing.com"]],
  ["linktree", "siLinktree", ["linktree"], ["linktr.ee"]],
  ["calendly", "siCalendly", ["calendly"], ["calendly.com"]],
  ["keybase", "siKeybase", ["keybase"], ["keybase.io"]],
  ["matrix", "siMatrix", ["matrix"], ["matrix.to"]],
  ["patreon", "siPatreon", ["patreon"], ["patreon.com"]],
  ["buymeacoffee", "siBuymeacoffee", ["buy me a coffee"], ["buymeacoffee.com"]],
  ["kofi", "siKofi", ["ko fi", "kofi"], ["ko-fi.com"]],
  ["spotify", "siSpotify", ["spotify"], ["open.spotify.com", "spotify.com"]],
  ["soundcloud", "siSoundcloud", ["soundcloud"], ["soundcloud.com"]],
  ["vimeo", "siVimeo", ["vimeo"], ["vimeo.com"]],
  ["rss", "siRss", ["rss", "blog feed"], []],
];

const icons = [];
const names = {};
const hosts = {};
for (const [id, source, brandNames, brandHosts] of BRANDS) {
  let box = "0 0 24 24";
  let d;
  // biome-ignore lint/performance/noDynamicNamespaceImportAccess: a build script, nothing is bundled
  if (source.startsWith("si")) d = si[source]?.path;
  else {
    // biome-ignore lint/performance/noDynamicNamespaceImportAccess: a build script, nothing is bundled
    const icon = fa[source]?.icon;
    if (icon) {
      box = `0 0 ${icon[0]} ${icon[1]}`;
      d = icon[4];
    }
  }
  if (typeof d !== "string") throw new Error(`No icon "${source}" for ${id}.`);
  icons.push(`  ${JSON.stringify(id)}: { box: ${JSON.stringify(box)}, d: ${JSON.stringify(d)} },`);
  for (const name of [id, ...brandNames]) names[name.replace(/[^a-z0-9]/g, "")] = id;
  for (const host of brandHosts) hosts[host] = id;
}

const file = `// Generated by scripts/brand-icons.mjs (pnpm brand-icons). Do not edit by hand.
// Logos from Simple Icons (CC0 1.0) and, for linkedin, slack and codepen, Font Awesome Free
// (CC BY 4.0, https://fontawesome.com/license/free). The logos are trademarks of their owners.

export interface BrandIcon {
  /** The SVG viewBox. */
  box: string;
  /** One filled path. */
  d: string;
}

export const BRAND_ICONS: Record<string, BrandIcon> = {
${icons.join("\n")}
};

/** A network's name, lowercased with everything but letters and digits removed, to its logo. */
export const BRAND_NAMES: Record<string, string> = ${JSON.stringify(names, null, 2)};

/** A link's host (without "www.") to its logo. Subdomains match too. */
export const BRAND_HOSTS: Record<string, string> = ${JSON.stringify(hosts, null, 2)};
`;

const out = new URL("../packages/schema/src/render/brand-icons.ts", import.meta.url);
writeFileSync(out, file);
console.log(
  `Wrote ${BRANDS.length} logos (${Math.round(file.length / 1024)} kB) to ${out.pathname}`,
);

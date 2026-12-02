# BBC Sport as a set-piece assist source: check, 28 Nov 2026

## Result: blocked before any page could be read

- WebFetch on https://www.bbc.co.uk/usingthebbc/terms, https://www.bbc.co.uk/robots.txt,
  https://www.bbc.com/usingthebbc/terms and https://www.bbc.com/robots.txt all failed:
  "Claude Code is unable to fetch from www.bbc.co.uk" (same for bbc.com). Verified.
- WebSearch limited to bbc.co.uk / bbc.com refused: "The following domains are not accessible
  to our user agent: ['bbc.co.uk', 'bbc.com']", pointing to Anthropic's crawler opt-out page
  https://support.anthropic.com/en/articles/8896518. Verified. So the BBC has opted out of
  Anthropic's agents site-wide.
- Not tried on purpose: curl with a browser-like user agent, or the Wayback Machine. Both would
  get round a block the site owner set, so I left them alone.

## Q1 terms / robots (secondary sources only, unverified)
- Press Gazette: BBC .co.uk and .com block every AI bot in its sample:
  https://pressgazette.co.uk/platforms/news-sites-block-ai-web-crawlers-chatgpt-google/
- IETF 2024 slides co-written by BBC staff: BBC took steps to stop crawlers (OpenAI, Common Crawl):
  https://ftp-test.nic.funet.fi/pub/mirrors/ftp.ietf.org/slides/slides-aicontrolws-some-suggestions-to-improve-robotstxt-00.pdf
- June 2025: BBC legal letter to Perplexity for copyright infringement and breach of the BBC's terms of use;
  it demanded Perplexity "immediately stop scraping its content" (The Decoder, reporting the FT):
  https://the-decoder.com/bbc-threatens-perplexity-with-legal-action-over-alleged-unauthorized-use-of-its-content/
  https://heise.de/-10455263
- 2015 W3C list, BBC staff: "personal use" means use by a consumer (UCTA 1977 s25(1)):
  https://lists.w3.org/Archives/Public/public-odrl/2015Apr/0026.html
- Exact clauses from the current terms: NOT obtained.

## Q2-Q4 (Serie A / LaLiga / Bundesliga pages, corner tests, timing)
- Not tested: every BBC page is blocked to these tools.

# 🇱🇰 Latest Sri Lanka News API

<img src="https://github.com/user-attachments/assets/7443e30b-944e-4700-ac11-0f120ff1a45d"
     alt="lankaNews"
     width="100"
     height="100">

![Cron Health Check](https://github.com/KOTTAGENVH/Sri-Lankan-Latest-News-Api/actions/workflows/cronjobs.yaml/badge.svg)
![Scraper Health Check](https://github.com/KOTTAGENVH/Sri-Lankan-Latest-News-Api/actions/workflows/scraper_check.yaml/badge.svg)

Latest Sri Lanka News API is a **developer-friendly API** that provides up-to-date news content scraped from major Sri Lankan news websites.

When **Version 0 (v0)** was originally launched, many leading Sri Lankan news outlets did **not offer official public APIs**. This project was created to bridge that gap and make local news easily accessible to developers, startups, and researchers.

---

## 📘 Documentation

- **For detailed API usage and examples, please check rapidapi:**
- https://rapidapi.com/KOTTAGENVH/api/latest-sri-lankan-news

---

## ⚠️ Versioning & Deprecation Notice

- **v0 (Legacy APIs)** will be **deprecated by the end of 2026**
- Developers are **strongly encouraged to migrate to v1** for long-term support and improved performance

---

## 🚀 What’s New in Latest Sri Lanka News API - v1

### 🔹 Improved Performance
- Introduced **server-side caching** to help reduce latency and improve response times.

### 🔹 API Versioning
- Clear **API versioning** for better maintainability and long-term backward compatibility.

### 🔹 News History & GraphQL
- Historical news data is now stored and can be queried efficiently using **GraphQL**.
- Supports pagination, filtering, and selective field fetching.

### 🔹 Advanced Search
- Integrated **MongoDB Atlas Search** for faster and more accurate full-text searches across news content.

### 🔹 Developer Notifications
- Added a **dedicated API for developer notifications**, allowing subscribed users to stay informed about:
  - Future updates
  - New features
  - Deprecations and breaking changes

---

## 🧑‍💻 Who Is This API For?

- Developers building **news apps or dashboards**
- Researchers analyzing **Sri Lankan news trends**
- Startups needing **reliable local news data**
- Anyone who wants **structured access** to Sri Lanka’s news ecosystem

---

## 🏗️ Architecture

- **server/** – NestJS API (REST v0/v1 + GraphQL history), MongoDB Atlas Search, server side caching, deployed on Vercel
- **embedding_server/** – Python service that generates embeddings 
- **.github/workflows/** – scheduled scraping and health checks for the cron jobs and scrapers

---

## ⚖️ Legal & Attribution

Full terms: [Terms & Conditions](https://www.nowenkottage.com/legal)

Every response includes an `attribution` block naming the source, its URL, the retrieval
method, and the applicable licence. Wikipedia and Wikivoyage content is CC BY-SA 4.0; CISA
and NIST data is US Government public domain. All other sources remain the property of the
original publisher.

**Formal takedown requests** - if you are an authorized representative of a news agency and
wish to have your content excluded from this API, submit a request via the
[contact page](https://www.nowenkottage.com/contactus), including the source name, the URLs
concerned, and your role at the organization. We verify that requests come from an authorized
representative before actioning them, and we're based in Sri Lanka and can confirm in person
where that's easier for you. Fraudulent requests, impersonation of a publisher, or messages
containing malware or phishing links will be reported to the relevant authorities and to the
publisher being impersonated.

---

## 📬 Support & Contact

If you encounter any issues or have questions, feel free to reach out:

👉 https://www.nowenkottage.com/contactus

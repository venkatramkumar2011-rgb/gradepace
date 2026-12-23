import assert from "node:assert/strict";
import { test } from "node:test";
import { CalendarUrlError, calendarName, checkCalendarUrl, fetchIcs } from "./externalCalendar.ts";

const GOOGLE = "https://calendar.google.com/calendar/ical/sam%40gmail.com/private-0123456789abcdef0123456789abcdef/basic.ics";

test("accepts private addresses from Google, Apple and Outlook only", () => {
  assert.deepEqual(checkCalendarUrl(` ${GOOGLE} `), { url: GOOGLE, provider: "google" });
  assert.equal(checkCalendarUrl(GOOGLE.replace("https:", "webcal:")).url, GOOGLE);
  assert.equal(checkCalendarUrl("webcal://p42-caldav.icloud.com/published/2/abcDEF").provider, "apple");
  assert.equal(checkCalendarUrl("https://outlook.office365.com/owa/calendar/x@y.com/abc/calendar.ics").provider, "outlook");
  for (const bad of [
    "http://calendar.google.com/calendar/ical/a/private-abc/basic.ics", // not https
    "https://calendar.google.com.evil.com/calendar/ical/a/private-abc/basic.ics",
    "https://evil.example/basic.ics",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/calendar.ics",
    "https://user:pw@calendar.google.com/calendar/ical/a/private-abc/basic.ics",
    "https://calendar.google.com:8443/calendar/ical/a/private-abc/basic.ics",
    "https://calendar.google.com/calendar/embed?src=sam%40gmail.com", // the embed link
    "https://calendar.google.com/calendar/u/0/r", // the app itself
    "not a url",
    42,
  ]) assert.throws(() => checkCalendarUrl(bad), CalendarUrlError, String(bad));
});

const ok = (body: string, headers: Record<string, string> = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/calendar", ...headers } });

test("fetchIcs follows redirects only to calendar hosts, and checks what comes back", async () => {
  const cal = "BEGIN:VCALENDAR\r\nX-WR-CALNAME:Sam's calendar\r\nEND:VCALENDAR\r\n";
  assert.equal(await fetchIcs(GOOGLE, async () => ok(cal)), cal);
  assert.equal(calendarName(cal), "Sam's calendar");

  const hops: string[] = [];
  const viaRedirect = async (u: string | URL | Request) => {
    hops.push(String(u));
    return hops.length === 1
      ? new Response(null, { status: 302, headers: { location: "https://p01-calendars.icloud.com/x.ics" } })
      : ok(cal);
  };
  assert.equal(await fetchIcs("https://p42-caldav.icloud.com/published/2/a", viaRedirect as typeof fetch), cal);
  assert.equal(hops[1], "https://p01-calendars.icloud.com/x.ics");

  const toEvil = async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } });
  await assert.rejects(fetchIcs(GOOGLE, toEvil as typeof fetch), /somewhere else/);
  await assert.rejects(fetchIcs(GOOGLE, async () => new Response("<html>login</html>", { status: 200 })), /didn't return a calendar/);
  await assert.rejects(fetchIcs(GOOGLE, async () => new Response("", { status: 404 })), /doesn't work any more/);
  await assert.rejects(fetchIcs(GOOGLE, async () => ok("BEGIN:VCALENDAR", { "content-length": String(9 * 1024 * 1024) })), /too big/);
  const huge = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1024 * 1024)); } });
  await assert.rejects(fetchIcs(GOOGLE, async () => new Response(huge, { status: 200 })), /too big/);
});

import { average, parseGlucose } from "./glucose.js";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Droplet,
  Plus,
  LogOut,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ListChecks,
  Sunrise,
  Coffee,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import "./style.css";
const slots = [
  "Morning (fasting)",
  "After breakfast",
  "After lunch",
  "After dinner",
];
const icons = [Sunrise, Coffee, Sun, Moon];
const today = () => new Date().toISOString().slice(0, 10);
const format = (date) =>
  new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
// Embedded previews may block third-party cookies. Keep their token in memory only.
const embedded = window.self !== window.top;
let sessionToken;
async function api(path, method = "GET", body, sessionId) {
  const response = await fetch("/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(sessionId && { "X-Sweety-Tab": sessionId }),
      ...(embedded && { "X-Sweety-Embedded": "1" }),
      ...(sessionToken && { "X-Sweety-Session": sessionToken }),
    },
    body: JSON.stringify(body),
  }).catch(() => {
    throw Error("Connection lost. Check your internet and try again.");
  });
  if (path === "logout" && response.status === 401) return;
  if (response.status === 204) {
    if (path === "logout") sessionToken = undefined;
    return;
  }
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path.startsWith("readings"))
      window.dispatchEvent(new Event("session-ended"));
    throw Error(data.error);
  }
  if (data.token) {
    sessionToken = data.token;
    return { name: data.name };
  }
  return data;
}
function Logo() {
  return (
    <strong className="logo">
      <Droplet size={34} fill="currentColor" />
      Sweety
    </strong>
  );
}
function Auth({ setUser }) {
  const [signup, toggle] = useState(false),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setUser(
        await api(
          signup ? "register" : "login",
          "POST",
          Object.fromEntries(new FormData(e.target)),
        ),
      );
    } catch (e) {
      warn(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <form onSubmit={submit}>
        <Logo />
        <h1>{signup ? "Create your account" : "Welcome back"}</h1>
        <p>
          {signup
            ? "Start logging your blood glucose readings."
            : "Sign in to your blood glucose tracker."}
        </p>
        {signup && (
          <label>
            Name
            <input required name="name" />
          </label>
        )}
        <label>
          Email
          <input required type="email" name="email" />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            placeholder="At least 8 characters"
          />
        </label>
        <p role="alert">{error}</p>
        <button disabled={busy} className="primary">
          {signup ? "Create account" : "Sign in"}
        </button>
        <footer>
          {signup ? "Already registered?" : "New to Sweety?"}{" "}
          <button
            type="button"
            onClick={() => {
              warn("");
              toggle(!signup);
            }}
          >
            {signup ? "Sign in" : "Sign up"}
          </button>
        </footer>
      </form>
    </main>
  );
}
function Editor({ sessionId, item, close, done }) {
  const [error, warn] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const dialog = document.querySelector("dialog");
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function submit(e) {
    e.preventDefault();
    const { date, slot, value } = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      await api(
        item.id ? "readings/" + item.id : "readings",
        item.remove ? "DELETE" : item.id ? "PUT" : "POST",
        item.remove
          ? undefined
          : {
              date,
              slot: Number(slot),
              value: parseGlucose(value),
            },
        sessionId,
      );
      done(date || item.date);
    } catch (e) {
      warn(e.message);
      setBusy(false);
    }
  }
  return (
    <dialog onCancel={close}>
      <form onSubmit={submit}>
        <div className="row">
          <h2>{item.remove ? "Delete" : item.id ? "Edit" : "Add"} reading</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {item.remove ? (
          <p>
            Delete {slots[item.slot]} ({item.value} mg/dl) on{" "}
            {format(item.date)}?
          </p>
        ) : (
          <>
            <label>
              Date
              <input type="date" name="date" defaultValue={item.date} />
            </label>
            <label>
              Time slot
              <select name="slot" defaultValue={item.slot}>
                {slots.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Glucose (mg/dl)
              <input
                name="value"
                inputMode="numeric"
                defaultValue={item.value}
                placeholder="Enter a whole number"
              />
            </label>
          </>
        )}
        <p role="alert">{error}</p>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            className={item.remove ? "danger" : "primary"}
            disabled={busy}
          >
            {item.remove ? "Delete" : "Save reading"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
function Log({ data, daily, edit }) {
  const entries = daily
    ? slots.map(
        (_, slot) =>
          data.rows.find((r) => r.slot === slot) || {
            slot,
            date: data.bounds[0],
          },
      )
    : [...data.rows].reverse();
  return (
    <section>
      <div className="row">
        <h2>Reading log</h2>
        {daily && <small>{data.count} of 4</small>}
      </div>
      <div className="scroll">
        {entries.map((r) => {
          const Icon = icons[r.slot];
          return (
            <div className="entry" key={r.id || "empty" + r.slot}>
              <span className={"circle c" + r.slot}>
                <Icon />
              </span>
              <div className="grow">
                {slots[r.slot]}
                {!daily && <small>{format(r.date)}</small>}
              </div>
              {r.id ? (
                <>
                  <b>
                    {r.value} <small>mg/dl</small>
                  </b>
                  <button
                    aria-label={"Edit " + slots[r.slot]}
                    onClick={() => edit(r)}
                  >
                    <Pencil />
                  </button>
                  <button
                    aria-label={"Delete " + slots[r.slot]}
                    onClick={() => edit({ ...r, remove: true })}
                  >
                    <Trash2 />
                  </button>
                </>
              ) : (
                <button className="add" onClick={() => edit(r)}>
                  <Plus /> Add
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Dashboard({ user, signOut }) {
  const [date, setDate] = useState(today),
    [range, setRange] = useState("daily"),
    [data, setData] = useState(),
    [item, edit] = useState(),
    [version, refresh] = useState(0),
    [error, warn] = useState("");
  const daily = range === "daily";
  useEffect(() => {
    let active = true;
    setData(null);
    warn("");
    api(
      "readings?" + new URLSearchParams({ date, range }),
      "GET",
      undefined,
      user.sessionId,
    )
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [date, range, version]);
  function move(n) {
    setDate(
      new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10),
    );
  }
  return (
    <>
      <header>
        <div className="row wrap">
          <Logo />
          <div className="account">
            <span>{user.name[0].toUpperCase()}</span>
            <b>{user.name}</b>
            <button title="Sign out" onClick={() => signOut(user.sessionId)}>
              <LogOut />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="row title">
          <div>
            <h1>Glucose overview</h1>
            <p>Track your blood glucose readings and trends.</p>
          </div>
          <button
            className="primary"
            onClick={() =>
              edit({
                date,
                slot: daily
                  ? Math.max(
                      0,
                      slots.findIndex(
                        (_, i) => !data?.rows.some((r) => r.slot === i),
                      ),
                    )
                  : 0,
              })
            }
          >
            <Plus /> Add reading
          </button>
        </div>
        <div className="row controls">
          <nav>
            {Object.entries({
              daily: "Daily",
              mtd: "Month to date",
              monthly: "Previous month",
            }).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={key === range}
                onClick={() => setRange(key)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="date">
            <button aria-label="Previous day" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <input
              type="date"
              aria-label="Selected date"
              value={date}
              max={today()}
              onChange={(e) => {
                if (e.target.value && e.target.value <= today())
                  setDate(e.target.value);
              }}
            />
            <button
              aria-label="Next day"
              disabled={date >= today()}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {data && (
          <>
            {!daily && <p>{data.bounds.map(format).join(" – ")}</p>}
            <div className="stats">
              {[
                ["Average", Activity, data.average],
                ["Highest", ArrowUpRight, data.highest],
                ["Lowest", ArrowDownRight, data.lowest],
                ["Readings", ListChecks, data.count],
              ].map(([label, Icon, v], i) => (
                <section key={label}>
                  <div className="label">
                    <span className={"circle s" + i}>
                      <Icon />
                    </span>
                    {label}
                  </div>
                  <strong>{v ?? "—"}</strong>{" "}
                  <small>{i === 3 ? (daily ? "/ 4" : "total") : "mg/dl"}</small>
                </section>
              ))}
            </div>
            <div className="panels">
              <section>
                <h2>Glucose trend</h2>
                {data.count ? (
                  <Trend data={data} daily={daily} />
                ) : (
                  <div className="empty">
                    <Droplet />
                    <h3>No readings yet</h3>Add a reading to start tracking this
                    period.
                  </div>
                )}
              </section>
              <Log data={data} daily={daily} edit={edit} />
            </div>
          </>
        )}
        {item && (
          <Editor
            sessionId={user.sessionId}
            item={item}
            close={() => edit(null)}
            done={(d) => {
              edit(null);
              if (!item.remove) {
                setDate(d);
                setRange("daily");
              }
              refresh(version + 1);
            }}
          />
        )}
      </main>
    </>
  );
}
// Only a non-authenticating session identifier is shared between tabs.
const changeKey = "sweety.change";
const pendingKey = "sweety.pendingLogout";
function App() {
  const [user, setUser] = useState();
  const [pending, setPending] = useState(() =>
    embedded ? null : localStorage.getItem(pendingKey),
  );
  const [busy, setBusy] = useState(false);
  async function signOut(id) {
    setUser(null);
    sessionToken = undefined;
    if (embedded) return;
    setPending(id);
    localStorage.setItem(pendingKey, id);
    setBusy(true);
    try {
      await api("logout", "POST", undefined, id);
      if (localStorage.getItem(pendingKey) === id)
        localStorage.removeItem(pendingKey);
      setPending(null);
    } catch {
      // Keep the dashboard locked until the server confirms logout.
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    function clear() {
      active = false;
      sessionToken = undefined;
      setUser(null);
    }
    function sync(event) {
      if (event.key !== changeKey && event.key !== pendingKey) return;
      clear();
      setPending(localStorage.getItem(pendingKey));
    }
    window.addEventListener("session-ended", clear);
    if (!embedded) window.addEventListener("storage", sync);
    if (!pending)
      api("me")
        .then((data) => {
          if (active) setUser(data);
        })
        .catch(clear);
    return () => {
      active = false;
      window.removeEventListener("session-ended", clear);
      window.removeEventListener("storage", sync);
    };
  }, []);
  if (pending)
    return (
      <main className="auth">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            signOut(pending);
          }}
        >
          <Logo />
          <h1>Dashboard locked</h1>
          <p role="alert">
            {busy
              ? "Signing out…"
              : "Sign-out is unconfirmed. Check your connection and retry before leaving this device."}
          </p>
          <button className="primary" disabled={busy}>
            Retry sign out
          </button>
        </form>
      </main>
    );
  if (user === undefined) return null;
  return user ? (
    <Dashboard user={user} signOut={signOut} />
  ) : (
    <Auth
      setUser={(data) => {
        if (!embedded) localStorage.setItem(changeKey, data.sessionId);
        setUser(data);
      }}
    />
  );
}
createRoot(document.getElementById("root")).render(<App />);

function Trend({ data, daily }) {
  const days = Number(data.bounds[1].slice(-2));
  const labels = daily
    ? ["Fasting", "Breakfast", "Lunch", "Dinner"]
    : Array.from({ length: days }, (_, i) => String(i + 1));
  const points = labels.flatMap((label, i) => {
    const readings = data.rows.filter((r) =>
      daily ? r.slot === i : Number(r.date.slice(-2)) === i + 1,
    );
    if (!readings.length) return [];
    const value = Number(average(readings.map((r) => r.value)));
    return [
      { label, value, x: 56 + (i * 430) / Math.max(1, labels.length - 1) },
    ];
  });
  const values = points.map((p) => p.value);
  const step = Math.max(
    10,
    Math.ceil((Math.max(...values) - Math.min(...values) + 20) / 40) * 10,
  );
  const bottom = Math.max(0, Math.floor((Math.min(...values) - 10) / 10) * 10);
  const y = (v) => 218 - ((v - bottom) * 44) / step;
  const path = points
    .map(({ x, value }, i) => (i ? "L" : "M") + x + " " + y(value))
    .join(" ");
  return (
    <>
      <p className="caption">
        {daily ? "Blood glucose" : "Daily average"} (mg/dl)
      </p>
      <svg
        className="chart"
        viewBox="0 0 536 260"
        role="img"
        aria-label="Glucose readings in chronological order"
      >
        <defs>
          <linearGradient id="area" x2="0" y2="1">
            <stop stopColor="#17b89a" stopOpacity=".26" />
            <stop offset="1" stopColor="#17b89a" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <text x="30" y={223 - i * 44} textAnchor="end">
              {bottom + i * step}
            </text>
            <path
              stroke="#dbe6e6"
              strokeDasharray="4 4"
              d={"M42 " + (218 - i * 44) + "h470"}
            />
          </g>
        ))}
        <path fill="url(#area)" d={path + " V218 H" + points[0].x + "Z"} />
        <path
          fill="none"
          stroke="#009684"
          strokeWidth="3"
          strokeLinejoin="round"
          d={path}
        />
        {points.map(({ label, x, value }) => (
          <g key={label}>
            <circle
              cx={x}
              cy={y(value)}
              r={daily ? 6 : 4}
              fill="white"
              stroke="#009684"
              strokeWidth={daily ? 3 : 2}
            >
              <title>
                {label} · {value.toFixed(1)} mg/dl
              </title>
            </circle>
            {daily && (
              <text x={x} y={y(value) - 16} fontWeight="bold" fill="#007869">
                {value}
              </text>
            )}
          </g>
        ))}
        {labels.map(
          (label, i) =>
            (daily || i % Math.ceil(days / 7) === 0) && (
              <text
                key={label}
                x={56 + (i * 430) / Math.max(1, labels.length - 1)}
                y="250"
              >
                {label}
              </text>
            ),
        )}
      </svg>
    </>
  );
}

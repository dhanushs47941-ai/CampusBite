import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  ShoppingBag,
  Search,
  Plus,
  Minus,
  ArrowRight,
  Utensils,
  Sun,
  Coffee,
  Sandwich,
  Soup,
  LayoutGrid,
  UserRound,
  MapPin,
  Trash2,
  Flame,
} from "lucide-react";

import Admin from "./Admin";
import { api, categories, meals, steps, money, Order } from "./shared";
import "./style.css";

const icons = [LayoutGrid, Sun, Soup, Sandwich, Coffee];
const pageName = () => location.hash.slice(1) || "home";
function App() {
  const [page, setPage] = useState(pageName),
    [user, setUser] = useState(null),
    [menu, setMenu] = useState(null),
    [orders, setOrders] = useState(null);
  const [cart, setCart] = useState(() =>
    JSON.parse(localStorage.getItem("cb-items") || "{}"),
  );
  const [query, search] = useState(""),
    [filter, select] = useState("All"),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, notify] = useState("");
  const [policy, setPolicy] = useState(null);
  const blocked = (x) =>
    !x.price || !x.available || (policy?.open && !policy.ids.includes(x._id));
  const saved = JSON.parse(localStorage.getItem("cb-snapshots") || "{}");
  const admin = user?.role === "admin";
  const items = Object.keys(cart)
    .filter((id) => cart[id])
    .map(
      (id) =>
        menu?.find((x) => x._id === id) ?? {
          name: "Deleted dish",
          price: 0,
          ...saved[id],
          _id: id,
          available: policy?.open === false && !!saved[id]?.available,
        },
    );
  const restricted = items.filter(blocked);
  const schedule = policy && (
    <aside className="schedule" role="status">
      <Sun />{" "}
      <div>
        <strong>
          {policy.day},{" "}
          {new Date(policy.date + "T00:00:00Z").toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}{" "}
          &middot;{" "}
          {!policy.open
            ? "Canteen closed - Checkout closed"
            : policy.published
              ? "Open for orders"
              : "Checkout closed"}
        </strong>
        <p>
          {policy.vegetarianOnly
            ? "Vegetarian only on Thursdays"
            : policy.open
              ? "Monday to Friday · Vegetarian only on Thursdays"
              : "Orders reopen Monday. You can still edit your cart and track orders."}{" "}
          &middot; Asia/Kolkata
        </p>
        {page === "cart" && !policy.published && (
          <p>Today&rsquo;s menu hasn&rsquo;t been published yet</p>
        )}
        {page === "cart" && restricted.length > 0 && (
          <p className="text-red-800 font-semibold">
            Remove before checkout: {restricted.map((x) => x.name).join(", ")}
          </p>
        )}
      </div>
    </aside>
  );
  const total = items.reduce((a, x) => a + x.price * cart[x._id], 0);
  const count = items.reduce((a, x) => a + cart[x._id], 0);
  function change(id, n) {
    if (n > 0) {
      saved[id] = menu.find((x) => x._id === id) ?? saved[id];
      localStorage.setItem("cb-snapshots", JSON.stringify(saved));
    }
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(20, n)) }));
  }
  useEffect(() => {
    localStorage.setItem("cb-items", JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    function navigate() {
      setPage(pageName());
      fail("");
      notify("");
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  async function load() {
    try {
      const [u, p] = await Promise.all([api("/me"), api("/schedule")]);
      const m = u?.role === "admin" ? await api("/catalog") : p.dishes;
      setPolicy(p);
      setMenu(m);
      setUser(u);
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!menu) return;
    let live = true;
    async function refresh() {
      try {
        const [m, o, p] = await Promise.all([
          admin ? api("/catalog") : null,
          user && api("/orders"),
          api("/schedule"),
        ]);
        if (live) {
          setMenu(m ?? p.dishes);
          setOrders(o);
          setPolicy(p);
        }
      } catch (e) {
        if (live) fail(e.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [user?._id, !!menu, page]);
  async function run(action) {
    setBusy(true);
    fail("");
    notify("");
    try {
      await action();
    } catch (e) {
      fail(e.message);
      if (page === "cart") await load();
    } finally {
      setBusy(false);
    }
  }
  function quantity(x) {
    const n = cart[x._id] || 0;
    if (admin) return null;
    return n ? (
      <div className="qty">
        <button
          aria-label={"Decrease " + x.name}
          onClick={() => change(x._id, n - 1)}
        >
          <Minus />
        </button>
        {n}
        <button
          aria-label={"Increase " + x.name}
          disabled={n >= 20 || !x.available || blocked(x)}
          onClick={() => change(x._id, n + 1)}
        >
          <Plus />
        </button>
      </div>
    ) : (
      <button
        className="add"
        disabled={!x.available || blocked(x)}
        aria-label={"Add " + x.name}
        onClick={() => change(x._id, 1)}
      >
        <Plus />
        Add
      </button>
    );
  }
  const results = (policy?.dishes || []).filter(
    (x) =>
      (filter === "All" || filter === x.category) &&
      [x.name, x.description]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function group(meal, veg) {
    const dishes = results.filter(
      (x) => x.meal === meal && x.vegetarian === veg,
    );
    if (!dishes.length) return null;
    return (
      <section
        className="meal-group"
        aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      >
        <h2>
          <span className={veg ? "mark green" : "mark"} />
          {veg ? "Vegetarian" : "Non-vegetarian"} <small>{dishes.length}</small>
        </h2>
        <div className="meal-grid">
          {dishes.map((x) => (
            <article className="food-card" key={x._id}>
              <div className="food-photo">
                <img src={x.image} alt={x.name} />
                <span>{x.category}</span>
              </div>
              <div className="details">
                <h3>{x.name}</h3>
                <p>{x.description}</p>
                <div className="row">
                  <div>
                    <strong>{money(x.price)}</strong>
                    <div className={x.available && x.price ? "stock" : "sold"}>
                      {!x.price
                        ? "Price pending"
                        : !x.available
                          ? "Sold out"
                          : policy.open
                            ? "Available"
                            : "Browse only"}
                    </div>
                  </div>
                  {quantity(x)}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }
  const home = page === "home";
  const auth =
    ["login", "register", "admin-login"].includes(page) ||
    (!user && ["profile", "orders", "admin"].includes(page));
  const register = page === "register",
    staff = ["admin-login", "admin"].includes(page);
  return (
    <>
      <header>
        <nav className="wrap flex items-center">
          <a className="logo" href="#home">
            <i>
              <Utensils />
            </i>
            Campus<span>Bite</span>
          </a>
          <div className="links">
            {[
              ["home", "Home"],
              ["menu", "Menu"],
              ...(admin ? [["admin", "Dashboard"]] : [["orders", "My Orders"]]),
            ].map(([id, label]) => (
              <a
                key={id}
                className={page === id ? "active" : ""}
                href={"#" + id}
              >
                {label}
              </a>
            ))}
          </div>
          <a className="account" href={user ? "#profile" : "#login"}>
            <UserRound />
            {user ? "Profile" : "Log in"}
          </a>
          {!admin && (
            <a className="btn" href="#cart">
              <ShoppingBag />
              Cart <b>{count}</b>
            </a>
          )}
        </nav>
      </header>
      <main className="wrap">
        {error && (
          <div role="alert" className="bg-red-50 text-red-800 p-4 my-4">
            {error}{" "}
            <button
              onClick={() => {
                fail("");
                load();
              }}
            >
              Refresh
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="bg-green-50 text-green-800 p-4 my-4">
            {notice}
          </div>
        )}
        {!menu ? (
          <p>{error ? "Unable to connect." : "Loading CampusBite…"}</p>
        ) : auth ? (
          <form
            className="box max-w-md mx-auto"
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                const u = await api(
                  register ? "/register" : "/login",
                  "POST",
                  register ? data : { ...data, admin: staff },
                );
                setOrders(null);
                setUser(u);
                location.hash =
                  u.role === "admin" ? "admin" : count ? "cart" : "orders";
              });
            }}
          >
            <h2>
              {register
                ? "Join CampusBite"
                : staff
                  ? "Admin login"
                  : "Student login"}
            </h2>
            {register && (
              <label>
                Full name
                <input name="name" required maxLength="60" />
              </label>
            )}
            <label>
              Email
              <input type="email" name="email" required />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                required
                minLength="8"
                maxLength="64"
                placeholder="At least 8 characters"
              />
            </label>
            <button disabled={busy} className="btn">
              {register ? "Create account" : "Log in"}
            </button>
            <div className="row mt-5">
              <a href={register || staff ? "#login" : "#register"}>
                {register || staff ? "Student login" : "Create account"}
              </a>
              {!staff && <a href="#admin-login">Admin login</a>}
            </div>
          </form>
        ) : page === "profile" ? (
          <section className="box max-w-lg mx-auto">
            <h2>{user.name}</h2>
            <p>
              {user.email} · {user.role}
            </p>
            <div className="row mt-6">
              <a href={admin ? "#admin" : "#orders"}>
                {admin ? "Dashboard" : "Order history"}
              </a>
              <button
                className="btn"
                onClick={() =>
                  run(async () => {
                    await api("/logout", "POST", {});
                    setUser(null);
                    setMenu(policy.dishes);
                    setOrders(null);
                    setCart({});
                    location.hash = "home";
                  })
                }
              >
                Log out
              </button>
            </div>
          </section>
        ) : page === "admin" ? (
          admin ? (
            <Admin
              {...{
                menu,
                orders,
                busy,
                run,
                setMenu,
                setOrders,
                notify,
                today: policy.date,
              }}
            />
          ) : (
            <p>Administrator access required.</p>
          )
        ) : page === "orders" ? (
          <section className="max-w-3xl mx-auto">
            <h2>My orders</h2>
            {!orders ? (
              <p>Loading orders…</p>
            ) : orders.length ? (
              orders.map((o) => <Order key={o._id} o={o} />)
            ) : (
              <p>
                No orders yet. <a href="#menu">Browse menu</a>
              </p>
            )}
          </section>
        ) : page === "cart" ? (
          <section className="max-w-2xl mx-auto">
            <h2>Your cart</h2>
            {schedule}
            {!count ? (
              <p>
                Your cart is empty. <a href="#menu">Browse menu</a>
              </p>
            ) : (
              <>
                {items.map((x) => (
                  <div
                    className="row py-5 border-b border-stone-200 flex-wrap"
                    key={x._id}
                  >
                    <img
                      className="w-16 h-16 rounded-xl object-cover"
                      src={x.image}
                      alt=""
                    />
                    <div className="grow">
                      {x.name}
                      <p>
                        {blocked(x)
                          ? "Unavailable today"
                          : x.available
                            ? money(x.price * cart[x._id])
                            : "Sold out"}
                      </p>
                    </div>
                    {quantity(x)}
                    <button
                      aria-label={"Remove " + x.name}
                      onClick={() => change(x._id, 0)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
                <div className="row my-6">
                  <strong>Total {money(total)}</strong>
                  <p>Pay at pickup</p>
                </div>
                <button
                  className="btn"
                  disabled={
                    busy ||
                    admin ||
                    !policy?.open ||
                    !policy.published ||
                    restricted.length > 0 ||
                    items.some((x) => !x.available)
                  }
                  onClick={() =>
                    !user
                      ? (location.hash = "login")
                      : run(async () => {
                          const order = await api("/orders", "POST", {
                            items: items.map((x) => ({
                              id: x._id,
                              quantity: cart[x._id],
                              price: x.price,
                            })),
                          });
                          setOrders([order, ...(orders || [])]);
                          setCart({});
                          location.hash = "orders";
                        })
                  }
                >
                  {admin
                    ? "Students only"
                    : user
                      ? "Place order"
                      : "Log in to order"}{" "}
                  <ArrowRight />
                </button>
              </>
            )}
          </section>
        ) : home || page === "menu" ? (
          <>
            {home && (
              <section className="welcome">
                <div>
                  <span className="eyebrow">
                    <MapPin /> CAMPUS CANTEEN
                  </span>
                  <h1>
                    Good food.
                    <br />
                    <span>Between classes.</span>
                  </h1>
                  <p>Pick up at the main canteen and pay at the counter.</p>
                </div>
                <div className="art" aria-hidden="true">
                  <Utensils />
                  <Flame />
                  <Coffee />
                </div>
              </section>
            )}
            <div className="row flex-wrap mb-4">
              <h2>Today&rsquo;s Menu</h2>
              {policy.published && (
                <label className="search">
                  <Search />
                  <input
                    type="search"
                    placeholder="Search dishes..."
                    aria-label="Search dishes"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              )}
            </div>
            {schedule}
            {policy.published ? (
              <>
                <div className="filters">
                  {["All", ...categories].map((c, i) => {
                    const Icon = icons[i];
                    return (
                      <button
                        key={c}
                        aria-pressed={filter === c}
                        className={filter === c ? "chosen" : ""}
                        onClick={() => select(c)}
                      >
                        <Icon />
                        {c}
                      </button>
                    );
                  })}
                </div>
                {meals.map((meal) =>
                  results.some((x) => x.meal === meal) ? (
                    <section className="service" key={meal} aria-label={meal}>
                      <h2>{meal}</h2>
                      {group(meal, true)}
                      {!policy.vegetarianOnly && group(meal, false)}
                    </section>
                  ) : null,
                )}
                {!results.length && (
                  <div className="box row">
                    <p>No matching dishes today.</p>
                    <button
                      onClick={() => {
                        search("");
                        select("All");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </>
            ) : (
              <section className="waiting">
                <Coffee />
                <h3>Today&rsquo;s menu hasn&rsquo;t been published yet</h3>
                <p>
                  This page updates automatically when the canteen publishes the
                  menu.
                </p>
              </section>
            )}
          </>
        ) : (
          <a href="#home">Return home</a>
        )}
      </main>
      <footer className="wrap row">
        <span className="flex gap-2">
          <MapPin />
          Main campus canteen
        </span>
        <a href={admin ? "#admin" : "#admin-login"}>Admin portal</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

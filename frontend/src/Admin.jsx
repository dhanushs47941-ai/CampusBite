import Daily from "./Daily";
import { useState } from "react";
import { api, categories, meals, steps, money, Order } from "./shared";
export default function Admin({
  menu,
  orders,
  busy,
  run,
  setMenu,
  setOrders,
  notify,
  today,
}) {
  const [edit, setEdit] = useState(null),
    [tab, setTab] = useState("Orders");
  return (
    <>
      <h2>Admin dashboard</h2>
      <div className="grid sm:grid-cols-3 gap-4 my-6">
        {orders &&
          [
            ["Total orders", orders.length],
            [
              "Open orders",
              orders.filter((o) => o.status !== "Completed").length,
            ],
            [
              "Completed sales",
              money(
                orders.reduce(
                  (n, o) => n + (o.status === "Completed" ? o.total : 0),
                  0,
                ),
              ),
            ],
          ].map(([k, v]) => (
            <article key={k} className="p-5">
              <p>{k}</p>
              <strong>{v}</strong>
            </article>
          ))}
      </div>
      <div className="filters">
        {["Orders", "Daily menu", "Manage menu"].map((t) => (
          <button
            key={t}
            className={tab === t ? "chosen" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Orders" ? (
        !orders ? (
          <p>Loading…</p>
        ) : !orders.length ? (
          <p>No orders yet.</p>
        ) : (
          orders.map((o) => (
            <Order o={o} key={o._id}>
              {o.status !== "Completed" && (
                <button
                  className="btn mt-5"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const updated = await api("/orders/" + o._id, "PATCH", {
                        status: steps[steps.indexOf(o.status) + 1],
                      });
                      setOrders((old) =>
                        old.map((x) => (x._id === o._id ? updated : x)),
                      );
                      notify("Order updated.");
                    })
                  }
                >
                  Mark {steps[steps.indexOf(o.status) + 1]}
                </button>
              )}
            </Order>
          ))
        )
      ) : tab === "Daily menu" ? (
        <Daily {...{ menu, today, busy, run }} />
      ) : edit ? (
        <form
          className="box"
          key={edit._id || "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            data.price = data.price ? Number(data.price) : null;
            data.available = !!data.available;
            data.vegetarian = data.vegetarian === "veg";
            run(async () => {
              const saved = await api(
                "/menu" + (edit._id ? "/" + edit._id : ""),
                edit._id ? "PUT" : "POST",
                data,
              );
              setMenu((old) =>
                edit._id
                  ? old.map((x) => (x._id === saved._id ? saved : x))
                  : [...old, saved],
              );
              setEdit(null);
              notify("Dish saved.");
            });
          }}
        >
          <h3>{edit._id ? "Edit dish" : "New dish"}</h3>
          {["name", "description", "image", "price"].map((key) => (
            <label className="capitalize" key={key}>
              {key === "image"
                ? "Image URL (/images/naan.png or HTTPS)"
                : key === "price"
                  ? "Price (₹)"
                  : key}
              <input
                name={key}
                required={key !== "price"}
                defaultValue={edit[key] ?? ""}
                type={key === "price" ? "number" : "text"}
                min="1"
                max="10000"
              />
            </label>
          ))}
          <label>
            Meal <small>(required)</small>
            <select name="meal" required defaultValue={edit.meal ?? ""}>
              <option disabled value="">
                Select meal
              </option>
              {meals.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <p>
              Changing the meal moves this dish on every date where it is
              published.
            </p>
          </label>
          <label>
            Category
            <select name="category" defaultValue={edit.category}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              name="available"
              defaultChecked={edit.available ?? false}
            />{" "}
            Available
          </label>
          <label>
            Diet
            <select
              name="vegetarian"
              required
              defaultValue={
                edit.vegetarian == null
                  ? ""
                  : edit.vegetarian
                    ? "veg"
                    : "nonveg"
              }
            >
              <option disabled value="">
                Select diet
              </option>
              <option value="veg">Vegetarian</option>
              <option value="nonveg">Non-vegetarian</option>
            </select>
          </label>
          <div className="row">
            <button className="btn" disabled={busy}>
              Save dish
            </button>
            <button type="button" onClick={() => setEdit(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <button className="btn" onClick={() => setEdit({})}>
            Add dish
          </button>
          {menu.map((x) => (
            <div
              className="row flex-wrap py-5 border-b border-stone-200"
              key={x._id}
            >
              <span className="grow">
                {x.name} · {x.meal} &middot; {money(x.price)} ·{" "}
                {x.vegetarian ? "Veg" : "Non-veg"} &middot;{" "}
                {x.available ? "Available" : "Unavailable"}
              </span>
              <button
                onClick={() => {
                  setEdit(x);
                  scrollTo(0, 0);
                }}
              >
                Edit
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  confirm("Delete " + x.name + "?") &&
                  run(async () => {
                    await api("/menu/" + x._id, "DELETE");
                    setMenu((old) => old.filter((m) => m._id !== x._id));
                    notify("Dish deleted.");
                  })
                }
              >
                Delete
              </button>
            </div>
          ))}
        </>
      )}
    </>
  );
}

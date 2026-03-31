"use client";

import { useState, useEffect } from "react";
import useAuth from "@/hook/useAuth";

export default function TodayRental() {
  const { loading } = useAuth("admin");
  const today = new Date().toISOString().split("T")[0];

  const [isRange, setIsRange] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);

  const [cars, setCars] = useState([]);
  const [rentals, setRentals] = useState([]);

  const loadRentals = async () => {
    const res = await fetch("/api/rentals");
    const data = await res.json();
    setRentals(data);
  };

  const loadCars = async () => {
    const res = await fetch("/api/cars");
    const data = await res.json();
    setCars(data.filter((c) => c.availability === true));
  };

  useEffect(() => {
    loadRentals();
    loadCars();
  }, []);

  const inRange = (date) => {
    if (isRange) {
      const from = startDate || today;
      const to = endDate || today;
      return date >= from && date <= to;
    }
    return date === selectedDate;
  };

  const pickUpFiltered = rentals.filter((r) => inRange(r.rental_start_date));
  const returnFiltered = rentals.filter((r) => inRange(r.rental_due_date));

  const refDate = isRange ? startDate : selectedDate;
  const rentingToday = rentals.filter(
    (r) => r.rental_start_date <= refDate && r.rental_due_date >= refDate,
  );
  const availableToday = cars.length - rentingToday.length;

  const totalSalesFiltered = pickUpFiltered.reduce(
    (sum, r) => sum + Number(r.rental_total_amount || 0),
    0,
  );

  const combinedIds = new Set([
    ...pickUpFiltered.map((r) => r.rental_id),
    ...returnFiltered.map((r) => r.rental_id),
  ]);
  const todayRentals = rentals.filter((r) => combinedIds.has(r.rental_id));

  if (loading) {
    return (
      <div className="p-10 text-center text-gray-500">
        Checking authentication...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mt-10 px-10">
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <h2 className="text-2xl font-semibold text-gray-700">Today Rental</h2>

          <div className="inline-flex items-center rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <button
              onClick={() => setIsRange((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-r border-gray-200 transition-colors ${
                isRange
                  ? "bg-blue-500 text-white"
                  : "bg-gray-50 text-gray-500 hover:bg-gray-100"
              }`}
            >
              <span>📅</span>
              <span>{isRange ? "Date " : "Date"}</span>
            </button>

            {!isRange && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-2 text-sm text-gray-700 bg-white focus:outline-none cursor-pointer"
              />
            )}

            {isRange && (
              <div className="flex items-center divide-x divide-gray-200">
                <input
                  type="date"
                  value={startDate}
                  max={endDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-3 py-2 text-sm text-gray-700 bg-white focus:outline-none cursor-pointer"
                />
                <span className="px-2 text-gray-400 text-xs bg-gray-50">→</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-3 py-2 text-sm text-gray-700 bg-white focus:outline-none cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 w-full">
          <div className="bg-gray-100 rounded-xl p-4 text-center w-35 h-30">
            <p className="text-sm text-gray-600">Total Cars</p>
            <p className="text-3xl font-bold text-gray-800 mt-2">
              {cars.length}
            </p>
          </div>
          <div className="bg-blue-50 rounded-xl p-4 text-center w-35 h-30">
            <p className="text-sm text-blue-700">Pick Up</p>
            <p className="text-3xl font-bold text-blue-600 mt-2">
              {pickUpFiltered.length}
            </p>
          </div>
          <div className="bg-indigo-50 rounded-xl p-4 text-center w-35 h-30">
            <p className="text-sm text-indigo-700">Available</p>
            <p className="text-3xl font-bold text-indigo-600 mt-2">
              {availableToday}
            </p>
          </div>
          <div className="bg-green-50 rounded-xl p-4 text-center w-35 h-30">
            <p className="text-sm text-green-700">Return</p>
            <p className="text-3xl font-bold text-green-600 mt-2">
              {returnFiltered.length}
            </p>
          </div>
        </div>

        <div className="bg-gray-900 rounded-xl p-4 text-center w-full h-30">
          <p className="text-sm text-gray-300">
            Sales {isRange ? "in Range" : "Today"}
          </p>
          <p className="text-3xl font-bold text-white mt-2">
            ฿{totalSalesFiltered.toLocaleString()}
          </p>
          <p className="text-xs text-gray-400 mt-1">From pick-ups</p>
        </div>
      </div>

      <div className="bg-white shadow-sm rounded-xl p-8 border border-gray-100">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">
          {isRange ? "Rentals Days" : "Today Rental"}
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-700">
                <th className="px-3 py-2 text-left font-medium">Type</th>
                <th className="px-3 py-2 text-left font-medium">CustID</th>
                <th className="px-3 py-2 text-left font-medium">CarID</th>
                <th className="px-3 py-2 text-left font-medium">Start Date</th>
                <th className="px-3 py-2 text-left font-medium">Due Date</th>
                <th className="px-3 py-2 text-left font-medium">Rent Fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {todayRentals.map((rental, i) => {
                const isPickUp = inRange(rental.rental_start_date);
                const isReturn = inRange(rental.rental_due_date);

                const badge =
                  isReturn && !isPickUp ? (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700">
                      Return
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700">
                      Pick-up
                    </span>
                  );

                return (
                  <tr
                    key={i}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => handleSelectRental(rental.rental_id)}
                  >
                    <td className="px-3 py-2">{badge}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1 items-center">
                        <img
                          src={rental.customers.img_url || "/default_user.png"}
                          className="rounded-full w-5 h-5"
                        />
                        <p>{rental.customers.customer_id}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1 items-center">
                        <img
                          src={rental.cars.img_url || "/default_car.png"}
                          className="w-10 h-5 object-cover rounded-md"
                        />
                        <p>{rental.cars.car_reg_no}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">{rental.rental_start_date}</td>
                    <td className="px-3 py-2">{rental.rental_due_date}</td>
                    <td className="px-3 py-2">{rental.rental_total_amount}</td>
                  </tr>
                );
              })}
              {todayRentals.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-6 text-center text-gray-400"
                  >
                    No rental yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

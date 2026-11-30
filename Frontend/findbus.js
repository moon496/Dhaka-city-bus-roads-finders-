const fromLocation = document.getElementById("fromLocation");
const toLocation = document.getElementById("toLocation");

const swapButton = document.getElementById("swapButton");
const clearButton = document.getElementById("clearButton");
const useLocationButton = document.getElementById("useLocationButton");

const busSearchForm = document.getElementById("busSearchForm");
const searchMessage = document.getElementById("searchMessage");

const resultsContainer = document.getElementById("resultsContainer");
const resultsDescription = document.getElementById("resultsDescription");
const resultsCount = document.getElementById("resultsCount");

const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

let currentLocationCoordinates = null;

menuToggle.addEventListener("click", function () {
  navLinks.classList.toggle("show");
});

document.querySelectorAll(".nav-links a").forEach(function (link) {
  link.addEventListener("click", function () {
    navLinks.classList.remove("show");
  });
});

swapButton.addEventListener("click", function () {
  const fromValue = fromLocation.value;
  const toValue = toLocation.value;

  fromLocation.value = toValue;
  toLocation.value = fromValue;

  searchMessage.textContent = "";
  searchMessage.style.color = "";

  if (fromValue === "My Current Location") {
    currentLocationCoordinates = null;
  }
});

clearButton.addEventListener("click", function () {
  fromLocation.value = "";
  toLocation.value = "";

  currentLocationCoordinates = null;

  searchMessage.textContent = "";
  searchMessage.style.color = "";

  resultsContainer.innerHTML = `
        <div class="empty-state">
            <div class="empty-icon">🚌</div>
            <h3>Find a Bus for Your Journey</h3>
            <p>
                Enter your starting point and destination
                to see matching bus options here.
            </p>
        </div>
    `;

  resultsDescription.textContent =
    "Search for a journey to see available buses.";
  resultsCount.textContent = "0 Buses";
  document.getElementById("demoNotice").style.display = "none";
  fromLocation.focus();
});

useLocationButton.addEventListener("click", function () {
  searchMessage.style.color = "#299b7e";
  searchMessage.textContent = "Getting your current location...";

  if (!navigator.geolocation) {
    searchMessage.style.color = "#b45b4d";
    searchMessage.textContent =
      "Your browser does not support location services.";
    return;
  }

  navigator.geolocation.getCurrentPosition(
    function (position) {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;

      currentLocationCoordinates = { latitude: latitude, longitude: longitude };
      fromLocation.value = "My Current Location";

      searchMessage.style.color = "#299b7e";
      searchMessage.textContent =
        "Your current location has been added successfully.";
    },
    function () {
      searchMessage.style.color = "#b45b4d";
      searchMessage.textContent =
        "Unable to get your location. Please allow location access.";
    },
  );
});

busSearchForm.addEventListener("submit", function (event) {
  event.preventDefault();

  const from = fromLocation.value.trim();
  const to = toLocation.value.trim();

  searchMessage.style.color = "#b45b4d";

  if (from === "" || to === "") {
    searchMessage.textContent =
      "Please enter both starting point and destination.";
    return;
  }

  if (from.toLowerCase() === to.toLowerCase()) {
    searchMessage.textContent =
      "Starting point and destination cannot be the same.";
    return;
  }

  if (to === "My Current Location") {
    searchMessage.textContent =
      "Please enter your destination in the To Location field.";
    return;
  }

  searchMessage.textContent = "";
  findMatchingBuses(from, to);
});

async function findMatchingBuses(from, to) {
  resultsContainer.innerHTML = `<div class="empty-state"><div class="empty-icon">⏳</div><h3>Searching...</h3></div>`;
  resultsCount.textContent = "...";

  try {
    const response = await fetch(
      `http://localhost:8000/api/search?start=${encodeURIComponent(from)}&end=${encodeURIComponent(to)}`,
    );
    const data = await response.json();
    displayResults(data, from, to);
  } catch (error) {
    console.error("Error fetching data:", error);
    resultsContainer.innerHTML = `<div class="no-results"><div class="empty-icon">❌</div><h3>Server Error</h3><p>Could not connect to the backend. Please check if the server is running.</p></div>`;
    resultsCount.textContent = "0 Buses";
  }
}

function displayResults(data, from, to) {
  resultsContainer.innerHTML = "";
  resultsDescription.textContent =
    "Showing bus options from " + from + " to " + to + ".";

  if (!data.legs || data.legs.length === 0) {
    resultsCount.textContent = "0 Buses";
    document.getElementById("demoNotice").style.display = "block";
    resultsContainer.innerHTML = `
            <div class="no-results">
                <div class="empty-icon">🔍</div>
                <h3>No Matching Buses Found</h3>
                <p>No matching route was found. Try another location.</p>
            </div>
        `;
    return;
  }

  resultsCount.textContent = data.legs.length + " Buses";
  document.getElementById("demoNotice").style.display = "block";

  data.legs.forEach(function (leg) {
    const busCard = document.createElement("div");
    busCard.className = "bus-card";

    const safeBus = escapeHTML(leg.bus);
    const safeFrom = escapeHTML(leg.from);
    const safeTo = escapeHTML(leg.to);

    busCard.innerHTML = `
            <div class="bus-card-top">
                <div class="bus-name-section">
                    <div class="bus-icon">🚌</div>
                    <div>
                        <h3>${safeBus}</h3>
                        <p>Bus route information</p>
                    </div>
                </div>
                <span class="demo-label">DATABASE</span>
            </div>
            <div class="bus-route-info">
                <div class="route-point">
                    <small>BOARD AT</small>
                    <strong>${safeFrom}</strong>
                </div>
                <div class="route-middle">→</div>
                <div class="route-point">
                    <small>GET OFF AT</small>
                    <strong>${safeTo}</strong>
                </div>
            </div>
            <div class="bus-card-bottom">
                <button class="view-route-button" data-from="${safeFrom}" data-to="${safeTo}">
                    View Route →
                </button>
            </div>
        `;

    resultsContainer.appendChild(busCard);
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, function (character) {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

resultsContainer.addEventListener("click", function (event) {
  const button = event.target.closest(".view-route-button");
  if (!button) return;

  const from = button.dataset.from;
  const to = button.dataset.to;

  let origin;
  if (from === "My Current Location" && currentLocationCoordinates) {
    origin =
      currentLocationCoordinates.latitude +
      "," +
      currentLocationCoordinates.longitude;
  } else {
    origin = from + ", Dhaka, Bangladesh";
  }

  const destination = to + ", Dhaka, Bangladesh";
  const googleMapsURL =
    "https://www.google.com/maps/dir/?api=1" +
    "&origin=" +
    encodeURIComponent(origin) +
    "&destination=" +
    encodeURIComponent(destination) +
    "&travelmode=transit";

  window.open(googleMapsURL, "_blank");
});

fromLocation.addEventListener("input", function () {
  searchMessage.textContent = "";
  searchMessage.style.color = "";
  currentLocationCoordinates = null;
});

toLocation.addEventListener("input", function () {
  searchMessage.textContent = "";
  searchMessage.style.color = "";
});

document.getElementById("currentYear").textContent = new Date().getFullYear();

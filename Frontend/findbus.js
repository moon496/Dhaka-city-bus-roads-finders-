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
let busDataPromise = null;

const MAX_TRANSFERS = 2;
const MAX_SEARCH_STATES = 20000;
const MAX_RESULTS = 10;

function normalizeStop(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function loadBusData() {
    if (!busDataPromise) {
        busDataPromise = window.busApi.getBuses().catch(function (error) {
            busDataPromise = null;
            throw error;
        });
    }

    return busDataPromise;
}

// Mobile Navigation
if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", function () {
        navLinks.classList.toggle("show");
    });

    document.querySelectorAll(".nav-links a").forEach(function (link) {
        link.addEventListener("click", function () {
            navLinks.classList.remove("show");
        });
    });
}

// Swap Locations
if (swapButton) {
    swapButton.addEventListener("click", function () {
        const fromValue = fromLocation.value;
        const toValue = toLocation.value;

        fromLocation.value = toValue;
        toLocation.value = fromValue;

        searchMessage.textContent = "";
        searchMessage.style.color = "";

        // GPS coordinates are valid only for the original current location.
        if (fromValue === "My Current Location" || toValue === "My Current Location") {
            currentLocationCoordinates = null;
        }
    });
}

// Clear Search
if (clearButton) {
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
                <p>Enter your starting point and destination to see matching bus options here.</p>
            </div>
        `;

        resultsDescription.textContent = "Search for a journey to see available buses.";
        resultsCount.textContent = "0 Buses";

        const demoNotice = document.getElementById("demoNotice");
        if (demoNotice) demoNotice.style.display = "none";

        fromLocation.focus();
    });
}

// Use Current Location
if (useLocationButton) {
    useLocationButton.addEventListener("click", function () {
        searchMessage.style.color = "#299b7e";
        searchMessage.textContent = "Getting your current location...";

        if (!navigator.geolocation) {
            searchMessage.style.color = "#b45b4d";
            searchMessage.textContent = "Your browser does not support location services.";
            return;
        }

        navigator.geolocation.getCurrentPosition(
            function (position) {
                currentLocationCoordinates = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                };

                fromLocation.value = "My Current Location";
                searchMessage.style.color = "#299b7e";
                searchMessage.textContent = "Your current location has been added successfully.";
            },
            function () {
                searchMessage.style.color = "#b45b4d";
                searchMessage.textContent = "Unable to get your location. Please allow location access.";
            }
        );
    });
}

// Search Bus Routes
if (busSearchForm) {
    busSearchForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const from = fromLocation.value.trim();
        const to = toLocation.value.trim();

        searchMessage.style.color = "#b45b4d";

        if (!from || !to) {
            searchMessage.textContent = "Please enter both starting point and destination.";
            return;
        }

        if (normalizeStop(from) === normalizeStop(to)) {
            searchMessage.textContent = "Starting point and destination cannot be the same.";
            return;
        }

        if (normalizeStop(to) === normalizeStop("My Current Location")) {
            searchMessage.textContent = "Please enter your destination in the To Location field.";
            return;
        }

        if (normalizeStop(from) === normalizeStop("My Current Location")) {
            searchMessage.textContent = "The route dataset has no stop coordinates to match your current location. Enter a nearby stop name instead.";
            return;
        }

        searchMessage.style.color = "#299b7e";
        searchMessage.textContent = "Searching direct and connected bus routes...";

        try {
            const matchingJourneys =
                await window.busApi.searchRoutes(from, to);

            searchMessage.textContent = "";
            searchMessage.style.color = "";
            displayResults(matchingJourneys, from, to);
        } catch (error) {
            console.error("Unable to search bus routes:", error);
            searchMessage.style.color = "#b45b4d";
            searchMessage.textContent = "Could not load bus routes from the backend. Check that the bus service is running and try again.";
        }
    });
}

// Build a graph from the JSON bus dataset and find journeys using BFS.
// Each listed route is searched in both directions. This is an assumption,
// not confirmation that the real bus operates in both directions.
function findMatchingBuses(buses, from, to) {
    const startKey = normalizeStop(from);
    const destinationKey = normalizeStop(to);

    if (!Array.isArray(buses) || !startKey || !destinationKey) return [];

    const graph = new Map();
    const stopNames = new Map();

    function addEdge(fromStop, toStop, busName, routeName) {
        const fromKey = normalizeStop(fromStop);
        const toKey = normalizeStop(toStop);
        if (!fromKey || !toKey || fromKey === toKey) return;

        if (!graph.has(fromKey)) graph.set(fromKey, []);
        graph.get(fromKey).push({
            to: toKey,
            toName: String(toStop),
            busName: busName,
            routeName: routeName,
            routeKey: normalizeStop(busName) + "::" + normalizeStop(routeName)
        });

        if (!stopNames.has(fromKey)) stopNames.set(fromKey, String(fromStop));
        if (!stopNames.has(toKey)) stopNames.set(toKey, String(toStop));
    }

    buses.forEach(function (bus) {
        (bus.routes || []).forEach(function (route) {
            const stops = Array.isArray(route.stop_names) ? route.stop_names : [];
            const busName = bus.bus_name || bus.source_name || "Bus service";
            const routeName = route.route_name || "Unnamed route";

            for (let i = 0; i < stops.length - 1; i++) {
                // Forward edge
                addEdge(stops[i], stops[i + 1], busName, routeName);
                // Reverse edge: assumed possible because direction data is absent.
                addEdge(stops[i + 1], stops[i], busName, routeName);
            }
        });
    });

    if (!graph.has(startKey) || !graph.has(destinationKey)) return [];

    // Queue state remembers the current route so a route change counts as a transfer.
    const queue = [{
        current: startKey,
        path: [startKey],
        legs: [],
        transfers: 0,
        currentRouteKey: null
    }];

    const results = [];
    let processedStates = 0;

    while (queue.length && processedStates < MAX_SEARCH_STATES) {
        const state = queue.shift();
        processedStates++;

        if (state.current === destinationKey) {
            const journeyPath = state.path.map(function (key) {
                return key === startKey ? String(from) :
                    key === destinationKey ? String(to) :
                    (stopNames.get(key) || key);
            });

            const legs = state.legs.map(function (leg) {
                return {
                    busName: leg.busName,
                    routeName: leg.routeName,
                    fromStop: leg.fromStop,
                    toStop: leg.toStop,
                    stops: leg.stops.slice()
                };
            });

            results.push({
                busName: legs.map(leg => leg.busName).join(" → "),
                routeName: legs.map(leg => leg.routeName).join(" + "),
                fromStop: String(from),
                toStop: String(to),
                transfers: state.transfers,
                totalStops: journeyPath.length - 1,
                stops: journeyPath,
                legs: legs
            });
            continue;
        }

        const connections = graph.get(state.current) || [];

        connections.forEach(function (edge) {
            // Avoid circular paths and repeated stops in a single journey.
            if (state.path.includes(edge.to)) return;

            const isChangingRoute = state.currentRouteKey !== null &&
                state.currentRouteKey !== edge.routeKey;
            const nextTransfers = state.transfers + (isChangingRoute ? 1 : 0);

            if (nextTransfers > MAX_TRANSFERS) return;

            const nextLegs = state.legs.map(function (leg) {
                return { ...leg, stops: leg.stops.slice() };
            });
            const lastLeg = nextLegs[nextLegs.length - 1];

            if (lastLeg && lastLeg.routeKey === edge.routeKey) {
                lastLeg.toStop = edge.toName;
                lastLeg.stops.push(edge.toName);
            } else {
                nextLegs.push({
                    busName: edge.busName,
                    routeName: edge.routeName,
                    routeKey: edge.routeKey,
                    fromStop: stopNames.get(state.current) || state.current,
                    toStop: edge.toName,
                    stops: [stopNames.get(state.current) || state.current, edge.toName]
                });
            }

            queue.push({
                current: edge.to,
                path: state.path.concat(edge.to),
                legs: nextLegs,
                transfers: nextTransfers,
                currentRouteKey: edge.routeKey
            });
        });
    }

    // Prefer fewer transfers, then fewer stops.
    results.sort(function (a, b) {
        return a.transfers - b.transfers || a.totalStops - b.totalStops;
    });

    // Remove duplicate journeys while retaining different route combinations.
    const uniqueResults = [];
    const seen = new Set();

    results.forEach(function (journey) {
        const signature = journey.legs.map(function (leg) {
            return leg.routeName + ":" + normalizeStop(leg.fromStop) + ">" + normalizeStop(leg.toStop);
        }).join("|");

        if (!seen.has(signature)) {
            seen.add(signature);
            uniqueResults.push(journey);
        }
    });

    return uniqueResults.slice(0, MAX_RESULTS);
}

// Display Direct and Connected Bus Results
function displayResults(journeys, from, to) {
    resultsContainer.innerHTML = "";
    resultsDescription.textContent = "Showing journey options from " + from + " to " + to + ".";
    resultsCount.textContent = journeys.length + " Journeys";

    const routeNotice = document.getElementById("demoNotice");
    if (routeNotice) {
        routeNotice.textContent = "Routes are based on the supplied dataset. Reverse directions and current bus operations are not independently verified.";
        routeNotice.style.display = "block";
    }

    if (journeys.length === 0) {
        resultsContainer.innerHTML = `
            <div class="no-results">
                <div class="empty-icon">🔍</div>
                <h3>No Connected Bus Route Found</h3>
                <p>No journey was found with a maximum of two bus changes. Check the stop names or try another location.</p>
            </div>
        `;
        return;
    }

    journeys.forEach(function (journey, journeyIndex) {
        const busCard = document.createElement("div");
        busCard.className = "bus-card";

        const legsHTML = journey.legs.map(function (leg, index) {
            const nextLeg = journey.legs[index + 1];

            const isActualBusChange =
                   nextLeg && leg.busName !== nextLeg.busName;

            const transferHTML = isActualBusChange
                  ? `<div class="transfer-notice">
                        🔄 Change bus at ${escapeHTML(leg.toStop)}
                       </div>`
                   : "";

            const stopsHTML = leg.stops.map(function (stop, stopIndex) {
                return `<span>${escapeHTML(stop)}</span>${stopIndex < leg.stops.length - 1 ? '<span aria-hidden="true"> → </span>' : ""}`;
            }).join("");

            return `
                <div class="journey-leg">
                    <h4>🚌 ${escapeHTML(leg.busName)}</h4>
                    <p>Route: ${escapeHTML(leg.routeName)}</p>
                    <div class="route-point">
                        <small>BOARD AT</small>
                        <strong>${escapeHTML(leg.fromStop)}</strong>
                    </div>
                    <div class="route-middle">↓</div>
                    <div class="route-point">
                        <small>GET OFF AT</small>
                        <strong>${escapeHTML(leg.toStop)}</strong>
                    </div>
                    <p class="leg-stops"><strong>Stops:</strong> ${stopsHTML}</p>
                    ${transferHTML}
                </div>
            `;
        }).join("");

        const safeFrom = escapeHTML(journey.fromStop);
        const safeTo = escapeHTML(journey.toStop);

        busCard.innerHTML = `
            <div class="bus-card-top">
                <div class="bus-name-section">
                    <div class="bus-icon">🚌</div>
                    <div>
                        <h3>Journey Option ${journeyIndex + 1}</h3>
                        <p>${journey.transfers === 0 ? "Direct Journey" : journey.transfers + " Bus Transfer(s)"}</p>
                    </div>
                </div>
                <span class="demo-label">ROUTE OPTION</span>
            </div>

            <div class="bus-route-info">
                <div class="route-point">
                    <small>FROM</small>
                    <strong>${safeFrom}</strong>
                </div>
                <div class="route-middle">→</div>
                <div class="route-point">
                    <small>TO</small>
                    <strong>${safeTo}</strong>
                </div>
            </div>

            <div class="journey-summary">
                <p><strong>Total stops:</strong> ${journey.totalStops}</p>
                <p><strong>Bus changes:</strong> ${journey.transfers}</p>
                <p><strong>Bus services:</strong> ${escapeHTML(journey.busName)}</p>
            </div>

            <div class="journey-details">
                <h4>Journey Details</h4>
                ${legsHTML}
            </div>

            <div class="bus-card-bottom">
                <span class="bus-route-label">Routes: ${escapeHTML(journey.routeName)}</span>
                <button class="view-route-button" data-from="${safeFrom}" data-to="${safeTo}">
                    View Route →
                </button>
            </div>
        `;

        resultsContainer.appendChild(busCard);
    });
}

// Escape dynamic text before inserting it into HTML.
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };
        return entities[character];
    });
}

// View the overall origin and destination in Google Maps.
// Google Maps may choose its own transit itinerary; it is not guaranteed
// to follow the exact bus legs calculated by this local dataset.
resultsContainer.addEventListener("click", function (event) {
    const button = event.target.closest(".view-route-button");
    if (!button) return;

    const from = button.dataset.from;
    const to = button.dataset.to;

    const origin = from === "My Current Location" && currentLocationCoordinates
        ? currentLocationCoordinates.latitude + "," + currentLocationCoordinates.longitude
        : from + ", Dhaka, Bangladesh";

    const destination = to + ", Dhaka, Bangladesh";
    const googleMapsURL = "https://www.google.com/maps/dir/?api=1" +
        "&origin=" + encodeURIComponent(origin) +
        "&destination=" + encodeURIComponent(destination) +
        "&travelmode=transit";

    window.open(googleMapsURL, "_blank", "noopener");
});

// Reset Message When Typing
fromLocation.addEventListener("input", function () {
    searchMessage.textContent = "";
    searchMessage.style.color = "";
    currentLocationCoordinates = null;
});

toLocation.addEventListener("input", function () {
    searchMessage.textContent = "";
    searchMessage.style.color = "";
});

// Current Year in Footer
const currentYearElement = document.getElementById("currentYear");
if (currentYearElement) {
    currentYearElement.textContent = new Date().getFullYear();
}

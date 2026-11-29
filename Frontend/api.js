
(function () {
    function getApiBase() {
        if (window.BUS_API_BASE) {
            return window.BUS_API_BASE;
        }

        const host = window.location.hostname;
        const protocol = window.location.protocol;

        if (host.endsWith(".app.github.dev")) {
            return protocol + "//" +
                host.replace(/-\d+\./, "-8000.") + "/api";
        }

        return protocol + "//" + host + ":8000/api";
    }

    const apiBase = getApiBase();

    async function getBuses() {
        const response = await fetch(apiBase + "/buses");

        if (!response.ok) {
            throw new Error("Bus API error: " + response.status);
        }

        const data = await response.json();

        if (!data.success || !Array.isArray(data.buses)) {
            throw new Error("Invalid bus API response.");
        }

        return data.buses;
    }

    // Search routes using the backend algorithm
    async function searchRoutes(start, end) {
        const url = apiBase + "/search?start=" +
            encodeURIComponent(start) +
            "&end=" + encodeURIComponent(end);

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Route search API error: " + response.status);
        }

        const data = await response.json();

        if (!data.path || !Array.isArray(data.legs)) {
            throw new Error("Invalid route search response.");
        }

        if (data.legs.length === 0) {
            return [];
        }

        const legs = [];
        let cursor = 0;

        data.legs.forEach(function (leg) {
            const fromIndex = data.path.indexOf(leg.from, cursor);

            if (fromIndex === -1) {
                throw new Error("Invalid route path: boarding stop missing.");
            }

            const toIndex = data.path.indexOf(leg.to, fromIndex);

            if (toIndex === -1) {
                throw new Error("Invalid route path: destination stop missing.");
            }

            legs.push({
                busName: leg.bus,
                routeName: leg.route,
                fromStop: leg.from,
                toStop: leg.to,
                stops: data.path.slice(fromIndex, toIndex + 1)
            });

            cursor = toIndex;
        });

        return [{
            busName: [...new Set(legs.map(l => l.busName))].join(" → "),
            routeName: legs.map(l => l.routeName).join(" + "),
            fromStop: data.path[0],
            toStop: data.path[data.path.length - 1],
            transfers: data.totalTransfers || 0,
            totalStops: data.totalStops,
            stops: data.path,
            legs: legs
        }];
    }

    window.busApi = {
        getBuses: getBuses,
        searchRoutes: searchRoutes
    };
})();

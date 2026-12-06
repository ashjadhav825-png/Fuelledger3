# Specify features to avoid, such as highways or tolls, for a route request

## Overview

When computing routes or route matrices using the Maps JavaScript API Routes
library (`Route` and `RouteMatrix` classes, which replace the legacy
`DirectionsService` and `DistanceMatrixService` objects), you can specify route
modifiers to avoid certain road features such as toll roads, highways, ferries,
or indoor steps.

Note that specifying features to avoid is treated as a strong preference rather
than a strict exclusion. If no viable alternative route exists without the
avoided feature, the returned route may still include that feature.

## Prerequisites

-   An active Google Cloud project with the **Maps JavaScript API** and **Routes
    API** enabled.
-   The `routes` library loaded via `google.maps.importLibrary("routes")`.
-   Familiarity with basic route requests using `Route.computeRoutes()` or
    `RouteMatrix.computeRouteMatrix()`.

--------------------------------------------------------------------------------

## Route Modifiers Reference

You configure features to avoid using the `routeModifiers` property in a
`ComputeRoutesRequest` or `ComputeRouteMatrixRequest` object:

Modifier Property | Type      | Description                                                 | Applicable Travel Modes
:---------------- | :-------- | :---------------------------------------------------------- | :----------------------
`avoidTolls`      | `boolean` | Avoids toll roads and bridges where possible.               | `DRIVING`, `TWO_WHEELER`
`avoidHighways`   | `boolean` | Avoids highways and controlled-access roads where possible. | `DRIVING`, `TWO_WHEELER`
`avoidFerries`    | `boolean` | Avoids ferries where possible.                              | `DRIVING`, `TWO_WHEELER`
`avoidIndoor`     | `boolean` | Avoids indoor steps and pathways where possible.            | `WALKING`

--------------------------------------------------------------------------------

## Implementation Workflow

### 1. Avoid Features in a Route Request (`Route.computeRoutes`)

To avoid specific features when calculating directions between an origin and
destination, pass the `routeModifiers` object inside the `ComputeRoutesRequest`
passed to `Route.computeRoutes()`.

```javascript
async function calculateRouteAvoidingFeatures() {
  // 1. Import the required libraries
  const { Map } = await google.maps.importLibrary("maps");
  const { Route } = await google.maps.importLibrary("routes");

  // 2. Initialize the map with usage attribution
  const map = new Map(document.getElementById("map"), {
    center: { lat: 37.7749, lng: -122.4194 },
    zoom: 10,
    mapId: "DEMO_MAP_ID",
    internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
  });

  // 3. Construct the ComputeRoutesRequest with routeModifiers
  const request = {
    origin: "San Francisco, CA",
    destination: "Oakland, CA",
    travelMode: "DRIVING",
    routeModifiers: {
      avoidTolls: true,
      avoidHighways: false,
      avoidFerries: true,
    },
    // Specify the fields to return in the response
    fields: ["path", "legs", "viewport", "durationMillis", "distanceMeters"],
    internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
  };

  try {
    // 4. Compute the route
    const { routes } = await Route.computeRoutes(request);

    if (routes && routes.length > 0) {
      const primaryRoute = routes[0];

      // Render the route polylines on the map
      const polylines = primaryRoute.createPolylines();
      polylines.forEach((polyline) => polyline.setMap(map));

      // Fit the map viewport to the route bounds
      if (primaryRoute.viewport) {
        map.fitBounds(primaryRoute.viewport);
      }

      console.log(`Distance: ${primaryRoute.distanceMeters} meters`);
      console.log(`Duration: ${primaryRoute.durationMillis / 1000} seconds`);
    } else {
      console.warn("No routes found for the given request.");
    }
  } catch (error) {
    console.error("Failed to compute route:", error);
  }
}

calculateRouteAvoidingFeatures();
```

### 2. Avoid Features in a Route Matrix Request (`RouteMatrix.computeRouteMatrix`)

You can also apply `routeModifiers` when computing travel times and distances
across multiple origins and destinations using
`RouteMatrix.computeRouteMatrix()`.

```javascript
async function calculateMatrixAvoidingFeatures() {
  const { RouteMatrix } = await google.maps.importLibrary("routes");

  const matrixRequest = {
    origins: ["San Francisco, CA", "San Jose, CA"],
    destinations: ["Oakland, CA", "Berkeley, CA"],
    travelMode: "DRIVING",
    routeModifiers: {
      avoidTolls: true,
      avoidHighways: true,
      avoidFerries: true,
    },
    fields: ["distanceMeters", "durationMillis", "condition"],
    internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
  };

  try {
    const { matrix } = await RouteMatrix.computeRouteMatrix(matrixRequest);

    matrix.rows.forEach((row, originIdx) => {
      row.items.forEach((item, destIdx) => {
        if (item.condition === "ROUTE_EXISTS") {
          console.log(
            `Origin ${originIdx} -> Destination ${destIdx}: ` +
            `${item.distanceMeters}m, ${Math.round(item.durationMillis / 1000)}s`
          );
        }
      });
    });
  } catch (error) {
    console.error("Failed to compute route matrix:", error);
  }
}

calculateMatrixAvoidingFeatures();
```

--------------------------------------------------------------------------------

## React Integration Pattern (`@vis.gl/react-google-maps`)

If you are building a React application using `@vis.gl/react-google-maps`, you
can pass route options (including `routeModifiers`) down to a custom `Route`
component and render the resulting route steps and viewport bounds.

Based on the
[official `@vis.gl/react-google-maps` Routes API example](https://github.com/visgl/react-google-maps/blob/HEAD/examples/routes-api/src/components/route.tsx?utm_campaign=gmp_git_agentskills_v1):

```tsx
import React, { useEffect, useState } from "react";
import { APIProvider, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";

type RouteAvoidanceProps = {
  origin: google.maps.LatLngLiteral;
  destination: google.maps.LatLngLiteral;
  avoidTolls?: boolean;
  avoidHighways?: boolean;
  avoidFerries?: boolean;
};

const RouteWithAvoidance: React.FC<RouteAvoidanceProps> = ({
  origin,
  destination,
  avoidTolls = false,
  avoidHighways = false,
  avoidFerries = false,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const [polylines, setPolylines] = useState<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map || !routesLib) return;

    const { Route } = routesLib as any;
    let isCancelled = false;

    const request = {
      origin,
      destination,
      travelMode: "DRIVING",
      routeModifiers: {
        avoidTolls,
        avoidHighways,
        avoidFerries,
      },
      fields: ["path", "viewport"],
      internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
    };

    Route.computeRoutes(request)
      .then((res: any) => {
        if (isCancelled || !res.routes?.length) return;

        const [route] = res.routes;
        const newPolylines: google.maps.Polyline[] = route.createPolylines();
        newPolylines.forEach((p) => p.setMap(map));
        setPolylines(newPolylines);

        if (route.viewport) {
          map.fitBounds(route.viewport);
        }
      })
      .catch((err: unknown) => {
        console.error("Error computing routes:", err);
      });

    // Cleanup existing polylines when dependencies change or component unmounts
    return () => {
      isCancelled = true;
      setPolylines((prev) => {
        prev.forEach((p) => p.setMap(null));
        return [];
      });
    };
  }, [map, routesLib, origin, destination, avoidTolls, avoidHighways, avoidFerries]);

  return null;
};

export const App = () => (
  <APIProvider apiKey="YOUR_API_KEY">
    <Map
      style={{ width: "100vw", height: "100vh" }}
      defaultCenter={{ lat: 37.7749, lng: -122.4194 }}
      defaultZoom={11}
      mapId="DEMO_MAP_ID"
      internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
    >
      <RouteWithAvoidance
        origin={{ lat: 37.7749, lng: -122.4194 }}
        destination={{ lat: 37.8044, lng: -122.2712 }}
        avoidTolls={true}
      />
    </Map>
  </APIProvider>
);
```

--------------------------------------------------------------------------------

## Migrating from Legacy `DirectionsService`

If you are migrating from the legacy `google.maps.DirectionsService` or
`google.maps.DistanceMatrixService` to the new `Route` and `RouteMatrix`
classes, move top-level avoidance flags into the `routeModifiers` object:

Legacy `DirectionsRequest` Property | New `ComputeRoutesRequest` Property
:---------------------------------- | :----------------------------------------
`avoidTolls: true`                  | `routeModifiers: { avoidTolls: true }`
`avoidHighways: true`               | `routeModifiers: { avoidHighways: true }`
`avoidFerries: true`                | `routeModifiers: { avoidFerries: true }`
*(Not supported)*                   | `routeModifiers: { avoidIndoor: true }`

--------------------------------------------------------------------------------

## Common Pitfalls & Best Practices

1.  **Travel Mode Compatibility**: Ensure the modifiers you pass match the
    `travelMode`. For example, `avoidIndoor` only applies to `WALKING` routes,
    while `avoidTolls`, `avoidHighways`, and `avoidFerries` apply to `DRIVING`
    and `TWO_WHEELER` travel modes. Passing incompatible modifiers can result in
    an `INVALID_ARGUMENT` error.
2.  **Soft Constraints**: `routeModifiers` bias the routing calculation away
    from the specified features, but they do not guarantee exclusion if the only
    possible path to the destination requires using a toll road, highway, or
    ferry.
3.  **Field Masking (`fields`)**: The `Route.computeRoutes()` and
    `RouteMatrix.computeRouteMatrix()` methods require a `fields` array in the
    request object. Always specify the minimum fields needed (e.g., `['path',
    'viewport', 'durationMillis', 'distanceMeters']`) to optimize latency and
    billing.
4.  **Polyline Lifecycle Cleanup**: When re-calculating routes dynamically (such
    as when a user toggles an "Avoid Tolls" checkbox), always call
    `polyline.setMap(null)` on previously rendered polylines before drawing the
    new route.

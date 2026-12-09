import React, { useMemo, useState } from 'react';
import { Box, CircularProgress } from "@mui/material";
import jwt from "jsonwebtoken";

// Signed Metabase dashboard embed. `dashboardId` is the Metabase dashboard number,
// `params` are the dashboard's locked filter values.
export default function MetabaseDashboard({ dashboardId, params = {} }) {
    const [isIframeLoading, setIsIframeLoading] = useState(true);

    const handleIframeLoad = () => {
        setIsIframeLoading(false);
    };

    const METABASE_SITE_URL = "https://reportingserver-eteyfkh8g0f2ctag.eastus-01.azurewebsites.net";
    // Build-time setting (REACT_APP_METABASE_SECRET_KEY in frontend/.env). It is compiled into the JS bundle, so anyone who can load
    // the app can read it: moving the signing to the server (backend/helpers/metabase.js already signs there) is the safer fix.
    const METABASE_SECRET_KEY = process.env.REACT_APP_METABASE_SECRET_KEY;
    // Memoise on the serialised params rather than the object: the parent rebuilds
    // its nav array on every render, so the object identity changes even when the
    // values don't. Re-signing would change the iframe src and reload the dashboard.
    const paramsKey = JSON.stringify(params);
    const iframeUrl = useMemo(() => {
        if (!METABASE_SECRET_KEY) return null; // not configured: show a message instead of crashing the page
        const payload = {
            resource: { dashboard: dashboardId },
            params: JSON.parse(paramsKey),
            exp: Math.round(Date.now() / 1000) + (10 * 60) // 10 minute expiration
        };
        const token = jwt.sign(payload, METABASE_SECRET_KEY);

        return METABASE_SITE_URL + "/embed/dashboard/" + token +
            "#background=false&bordered=false&titled=false";
    }, [dashboardId, paramsKey, METABASE_SECRET_KEY]);

    if (!iframeUrl) {
        return <Box sx={{ p: 3 }}>Dashboard embedding is not configured. Set REACT_APP_METABASE_SECRET_KEY in the front end's .env and restart.</Box>;
    }

    return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {isIframeLoading && (
                <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}>
                    <CircularProgress />
                </Box>
            )}
            <iframe
                src={iframeUrl}
                style={{ flex: 1, width: '100%', border: 'none' }}
                allowTransparency
                onLoad={handleIframeLoad}
            />
        </div>
    );
}

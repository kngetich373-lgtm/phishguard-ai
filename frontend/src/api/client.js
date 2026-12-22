import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
});
let refreshRequest = null;

function expireSession() {
  localStorage.removeItem("pg_token");
  localStorage.removeItem("pg_refresh_token");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("phishguard:session-expired"));
  }
}

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("pg_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const path = original?.url || "";
    if (
      error.response?.status !== 401 || !original || original._retry ||
      path.includes("/auth/login") || path.includes("/auth/register") ||
      path.includes("/auth/refresh") || path.includes("/auth/logout")
    ) return Promise.reject(error);

    const refreshToken = localStorage.getItem("pg_refresh_token");
    if (!refreshToken) {
      expireSession();
      return Promise.reject(error);
    }
    original._retry = true;
    try {
      if (!refreshRequest) {
        refreshRequest = axios
          .post(`${client.defaults.baseURL}/auth/refresh`, { refresh_token: refreshToken })
          .then((response) => response.data)
          .finally(() => { refreshRequest = null; });
      }
      const tokens = await refreshRequest;
      if (!tokens?.access_token || !tokens?.refresh_token) {
        throw new Error("The refresh endpoint returned an invalid session.");
      }
      localStorage.setItem("pg_token", tokens.access_token);
      localStorage.setItem("pg_refresh_token", tokens.refresh_token);
      original.headers = original.headers || {};
      original.headers.Authorization = `Bearer ${tokens.access_token}`;
      return client(original);
    } catch (refreshError) {
      expireSession();
      return Promise.reject(refreshError);
    }
  },
);

export default client;

// ---- Auth ----
export const registerUser = (payload) => client.post("/auth/register", payload);
export const loginUser = (email, password, mfaCode) => {
  const form = new URLSearchParams();
  form.append("username", email);
  form.append("password", password);
  if (mfaCode) form.append("mfa_code", mfaCode);
  return client.post("/auth/login", form, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
};
export const fetchMe = () => client.get("/auth/me");
export const logoutUser = (refreshToken) => {
  if (!refreshToken) return Promise.resolve();
  return axios.post(`${client.defaults.baseURL}/auth/logout`, { refresh_token: refreshToken });
};

// ---- Scanning ----
export const scanUrl = (url, config = {}) => client.post("/scan/url", { url }, config);
export const scanSms = (message, sender) => client.post("/scan/sms", { message, sender });
export const scanEmail = (subject, body, sender) => client.post("/scan/email", { subject, body, sender });

// ---- Alerts ----
export const fetchAlerts = () => client.get("/alerts");
export const markAlertRead = (id) => client.post(`/alerts/${id}/read`);

// ---- Reports ----
export const fetchSummary = () => client.get("/reports/summary");
export const fetchHistory = () => client.get("/reports/history");
export const fetchApiKeys = () => client.get("/reports/api-keys");
export const createApiKey = (label) => client.post("/reports/api-keys", null, { params: { label } });
export const revokeApiKey = (id) => client.delete(`/reports/api-keys/${id}`);

// ---- Team ----
export const fetchMyTeam = () => client.get("/team/me");
export const inviteMember = (payload) => client.post("/team/invite", payload);
export const acceptTeamInvite = (payload) => client.post("/team/invite/accept", payload);
export const removeTeamMember = (memberId) => client.delete(`/team/members/${memberId}`);
export const updateTeamMemberRole = (memberId, role) => client.patch(`/team/members/${memberId}/role`, { role });
export const transferTeamOwnership = (newOwnerId) => client.post("/team/transfer-ownership", { new_owner_id: newOwnerId });

export const confirmEmailVerification = (token) => client.post("/auth/email-verification/confirm", { token });
export const requestPasswordReset = (email) => client.post("/auth/password-reset/request", { email });
export const confirmPasswordReset = (token, new_password) => client.post("/auth/password-reset/confirm", { token, new_password });

// ---- Privacy ----
export const exportPersonalData = () => client.get("/privacy/export", { responseType: "blob" });
export const deletePersonalScanHistory = () => client.delete("/privacy/scans");
export const deletePersonalAccount = (payload) => client.delete("/privacy/account", { data: payload });

// ---- MFA ----
export const setupMfa = () => client.post("/auth/mfa/setup");
export const enableMfa = (code) => client.post("/auth/mfa/enable", { code });
export const disableMfa = (code) => client.post("/auth/mfa/disable", { code });

// ---- Billing ----
export const fetchBillingPlans = () => client.get("/billing/plans");
export const fetchMySubscription = () => client.get("/billing/me");
export const createBillingCheckout = (payload) => client.post("/billing/checkout", payload);
export const verifyBillingCheckout = (payload) => client.post("/billing/verify", payload);

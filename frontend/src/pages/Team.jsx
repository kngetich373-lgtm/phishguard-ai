import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Users, UserPlus, UserMinus } from "lucide-react";
import { fetchMyTeam, inviteMember, removeTeamMember, updateTeamMemberRole, transferTeamOwnership } from "../api/client";
import { Card, Button } from "../components/ui";
import { useAuth } from "../context/AuthContext";

export default function Team() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [team, setTeam] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteForm, setInviteForm] = useState({ email: "", full_name: "" });
  const [inviting, setInviting] = useState(false);

  const load = () => {
    fetchMyTeam()
      .then((res) => { setTeam(res.data); setError(""); })
      .catch((err) => setError(err.response?.data?.detail || "No team found."));
  };

  useEffect(() => { load(); }, []);

  const handleInvite = async (e) => {
    e.preventDefault();
    setInviting(true);
    setError("");
    setNotice("");
    try {
      await inviteMember(inviteForm);
      setInviteForm({ email: "", full_name: "" });
      setNotice("Invitation email sent. The recipient must accept the single-use link and create their own password.");
      load();
    } catch (err) {
      setError(err.response?.data?.detail || "Couldn't send that invitation.");
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (member, role) => {
    setError("");
    setNotice("");
    try {
      await updateTeamMemberRole(member.id, role);
      setNotice(`${member.email} is now ${role}. They must sign in again.`);
      load();
    } catch (err) {
      setError(err.response?.data?.detail || "Could not update that role.");
      load();
    }
  };


  const handleTransferOwnership = async (member) => {
    if (!window.confirm(`Transfer team ownership to ${member.email}? Both accounts will be signed out.`)) return;
    setError("");
    setNotice("");
    try {
      await transferTeamOwnership(member.id);
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "Could not transfer team ownership.");
    }
  };

  const handleRemove = async (member) => {
    if (!window.confirm(`Remove ${member.email} from this team? Their active sessions will be revoked.`)) return;
    setError("");
    setNotice("");
    try {
      await removeTeamMember(member.id);
      setNotice(`${member.email} was removed from the team.`);
      load();
    } catch (err) {
      setError(err.response?.data?.detail || "Could not remove that member.");
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-8 py-12">
      <div className="flex items-center gap-2.5 mb-1">
        <Users className="w-6 h-6 text-brand" />
        <h1 className="font-display text-2xl font-semibold">Team</h1>
      </div>
      <p className="text-ink/50 text-[14px] mb-8">Manage access to your organization's PhishGuard workspace.</p>

      {notice && <p role="status" className="mb-4 rounded-md bg-brand/[0.08] px-3 py-2 text-sm text-brand">{notice}</p>}
      {error && team && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}

      {!team ? (
        <Card className="p-8 text-center">
          <p className="text-ink/55 text-[14px]">{error || "Loading…"}</p>
          {error && <p className="text-ink/40 text-[13px] mt-2">Create a team name during sign-up to unlock team features.</p>}
        </Card>
      ) : (
        <>
          <Card className="p-6 mb-6">
            <p className="text-[13px] font-semibold text-ink/60 mb-4">{team.name} · {team.members.length} member{team.members.length !== 1 ? "s" : ""}</p>
            <div className="space-y-2">
              {team.members.map((member) => (
                <div key={member.id} className="flex items-center justify-between py-2 border-b border-line last:border-0">
                  <div>
                    <p className="text-[13.5px] font-medium">{member.full_name || member.email}</p>
                    <p className="text-[12px] text-ink/45">{member.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!member.is_email_verified && <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">INVITED</span>}
                    {user?.team_role === "owner" && member.id !== user.id && member.is_email_verified && (
                      <button type="button" onClick={() => handleTransferOwnership(member)} className="text-[11px] font-semibold text-brand hover:underline">
                        Transfer owner
                      </button>
                    )}
                    <span className="text-[11px] font-semibold text-ink/55 bg-ink/[0.05] px-2 py-0.5 rounded-full">{(member.team_role || (member.is_admin ? "owner" : "analyst")).toUpperCase()}</span>
                    {(user?.team_role === "owner" || user?.team_role === "admin") && member.id !== user.id && member.team_role !== "owner" && (
                      <select aria-label={`Role for ${member.email}`} value={member.team_role || "analyst"} onChange={(e) => handleRoleChange(member, e.target.value)} className="border border-line rounded-md px-2 py-1 text-xs bg-white">
                        {user?.team_role === "owner" && <option value="admin">Admin</option>}
                        <option value="analyst">Analyst</option><option value="viewer">Viewer</option>
                      </select>
                    )}
                    {(user?.team_role === "owner" || user?.team_role === "admin") && member.id !== user.id && member.team_role !== "owner" && (
                      <button type="button" onClick={() => handleRemove(member)} className="text-ink/45 hover:text-red-600" aria-label={`Remove ${member.email}`}>
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {user?.is_admin && (
            <Card className="p-6">
              <p className="text-[13px] font-semibold text-ink/60 mb-2 flex items-center gap-1.5"><UserPlus className="w-4 h-4" /> Invite a member</p>
              <p className="text-xs text-ink/45 mb-4">We email a secure, single-use invitation link. The recipient creates their own password.</p>
              <form onSubmit={handleInvite} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input required maxLength={120} placeholder="Full name" value={inviteForm.full_name}
                  onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })}
                  className="border border-line rounded-md px-3 py-2 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-brand/30" />
                <input required type="email" placeholder="Email" value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  className="border border-line rounded-md px-3 py-2 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-brand/30" />
                <Button type="submit" disabled={inviting} className="md:col-span-2 w-fit">
                  {inviting ? "Sending…" : "Send invitation"}
                </Button>
              </form>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

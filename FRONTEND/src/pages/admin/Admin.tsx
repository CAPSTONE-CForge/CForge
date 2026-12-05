// The admin area. Loaded only for a user the server calls an admin; every request is checked by the server again
// (403 FORBIDDEN), so a role changed meanwhile shows "no access" instead of data.
import { Link } from '../../components/primitives'
import AdminDashboard from './AdminDashboard'

export default function AdminPage({ parts }: { parts: string[] }) {
  switch (parts[0]) {
    case undefined: return <AdminDashboard />
    default: return <p className="text-[15px]">That admin page does not exist. <Link to="/admin" className="text-accent underline">Go to the admin dashboard</Link>.</p>
  }
}

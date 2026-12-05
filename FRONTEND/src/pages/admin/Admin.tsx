// The admin area. Loaded only for a user the server calls an admin; every request is checked by the server again
// (403 FORBIDDEN), so a role changed meanwhile shows "no access" instead of data.
import { Link } from '../../components/primitives'
import AdminDashboard from './AdminDashboard'
import AdminUsers from './AdminUsers'
import AdminUser from './AdminUser'

export default function AdminPage({ parts }: { parts: string[] }) {
  switch (parts[0]) {
    case undefined: return <AdminDashboard />
    case 'users': return parts[1] ? <AdminUser key={parts[1]} id={parts[1]} /> : <AdminUsers />
    default: return <p className="text-[15px]">That admin page does not exist. <Link to="/admin" className="text-accent underline">Go to the admin dashboard</Link>.</p>
  }
}

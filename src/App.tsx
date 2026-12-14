import { Navigate, Route, Routes } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { RequireAuth } from './components/RequireAuth'
import { SignIn } from './screens/SignIn'
import { ThisWeek } from './screens/ThisWeek'
import { ShoppingList } from './screens/ShoppingList'
import { Recipes } from './screens/Recipes'
import { Pantry } from './screens/Pantry'
import { Ask } from './screens/Ask'
import { Settings } from './screens/Settings'

export function App() {
  return (
    <Routes>
      <Route path="/signin" element={<SignIn />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/week" replace />} />
          <Route path="/week" element={<ThisWeek />} />
          <Route path="/list" element={<ShoppingList />} />
          <Route path="/recipes" element={<Recipes />} />
          <Route path="/pantry" element={<Pantry />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>
    </Routes>
  )
}

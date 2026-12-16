import { Navigate, Route, Routes } from 'react-router'
import { lazy, Suspense } from 'react'
import { AppLayout } from './components/AppLayout'
import { RequireAuth } from './components/RequireAuth'
import { SignIn } from './screens/SignIn'
import { ThisWeek } from './screens/ThisWeek'
import { ShoppingList } from './screens/ShoppingList'
import { Recipes } from './screens/Recipes'
import { RecipeDetail } from './screens/RecipeDetail'
import { RecipeForm } from './screens/RecipeForm'
import { Pantry } from './screens/Pantry'
import { Ask } from './screens/Ask'
import { Settings } from './screens/Settings'

const RecipeImport = lazy(() => import('./screens/RecipeImport').then(({ RecipeImport }) => ({ default: RecipeImport })))
const Stores = lazy(() => import('./screens/Stores').then(({ Stores }) => ({ default: Stores })))
const Items = lazy(() => import('./screens/Items').then(({ Items }) => ({ default: Items })))
const SetMeals = lazy(() => import('./screens/SetMeals').then(({ SetMeals }) => ({ default: SetMeals })))
const Members = lazy(() => import('./screens/Members').then(({ Members }) => ({ default: Members })))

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
          <Route path="/recipes/new" element={<RecipeForm />} />
          <Route path="/recipes/import" element={<Suspense fallback={null}><RecipeImport /></Suspense>} />
          <Route path="/recipes/:id" element={<RecipeDetail />} />
          <Route path="/recipes/:id/edit" element={<RecipeForm />} />
          <Route path="/pantry" element={<Pantry />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/stores/:storeId?" element={<Suspense fallback={null}><Stores /></Suspense>} />
          <Route path="/settings/items" element={<Suspense fallback={null}><Items /></Suspense>} />
          <Route path="/settings/set-meals" element={<Suspense fallback={null}><SetMeals /></Suspense>} />
          <Route path="/settings/members" element={<Suspense fallback={null}><Members /></Suspense>} />
        </Route>
      </Route>
    </Routes>
  )
}

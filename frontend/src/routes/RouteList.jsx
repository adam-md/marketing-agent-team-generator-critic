import Dashboard from "../views/Dashboard";

// Custom Marketing Agent Pages
import Campaigns from "../views/Campaigns";
import PostReview from "../views/PostReview";
import Knowledge from "../views/Knowledge";
import AgentChat from "../views/AgentChat";

//Auth
import Login from "../views/Authentication/LogIn/Login/Login";
import LoginSimple from "../views/Authentication/LogIn/LoginSimple";
import LoginClassic from "../views/Authentication/LogIn/LoginClassic";
import Signup from "../views/Authentication/SignUp/Signup";
import SignUpSimple from "../views/Authentication/SignUp/SignupSimple";
import SignupClassic from "../views/Authentication/SignUp/SignupClassic";
import LockScreen from "../views/Authentication/LockScreen";
import ResetPassword from "../views/Authentication/ResetPassword";
import Error404 from "../views/Authentication/Error404/Error404";
import Error503 from "../views/Authentication/Error503/Error503";


export const routes = [
    { path: 'dashboard', exact: true, component: Dashboard },
    { path: 'campaigns', exact: true, component: Campaigns },
    { path: 'post-review', exact: true, component: PostReview },
    { path: 'knowledge', exact: true, component: Knowledge },
    { path: 'chat', exact: true, component: AgentChat },
    
    //Error
    { path: 'error-404', exact: true, component: Error404 },
]

export const authRoutes = [
    { path: '/login', exact: true, component: Login },
    { path: '/login-simple', exact: true, component: LoginSimple },
    { path: '/login-classic', exact: true, component: LoginClassic },
    { path: '/signup', exact: true, component: Signup },
    { path: '/signup-simple', exact: true, component: SignUpSimple },
    { path: '/signup-classic', exact: true, component: SignupClassic },
    { path: '/lock-screen', exact: true, component: LockScreen },
    { path: '/reset-password', exact: true, component: ResetPassword },
    { path: '/error-503', exact: true, component: Error503 },
]
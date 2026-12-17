import { createWebHashHistory, createRouter } from 'vue-router'

import HomePage from './Home/HomePage.vue'
import AboutPage from './About/AboutPage.vue'
import MediaPage from './Media/MediaPage.vue'
import BlogHomePage from './Blog/BlogPage.vue'
import BlogViewPage from './Blog/BlogViewPage.vue'
import ProjectPage from './Projects/ProjectPage.vue'

const routes = [
  { path: '/', component: HomePage },
  { path: '/about', component: AboutPage },
  { path: '/blog/:id', component: BlogViewPage },
  { path: '/blog', component: BlogHomePage, meta: { list: 'listed' } },
  { path: '/staging', component: BlogHomePage, meta: { list: 'staging' } },
  { path: '/projects', component: ProjectPage },
  { path: '/media', component: MediaPage },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

export default router

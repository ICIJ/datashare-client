import { markRaw } from 'vue'

import IPhMagnifyingGlass from '~icons/ph/magnifying-glass'
import IPhListChecks from '~icons/ph/list-checks'
import IPhClockCounterClockwise from '~icons/ph/clock-counter-clockwise'
import IPhStack from '~icons/ph/stack'
import IPhRocketLaunch from '~icons/ph/rocket-launch'
import IPhDotsNine from '~icons/ph/dots-nine'
import IPhUsersThree from '~icons/ph/users-three'
import IPhPlus from '~icons/ph/plus'
import IPhFiles from '~icons/ph/files'
import IPhDownloadSimple from '~icons/ph/download-simple'
import IPhListMagnifyingGlass from '~icons/ph/list-magnifying-glass'
import IPhCirclesThreePlus from '~icons/ph/circles-three-plus'
import IPhChartBar from '~icons/ph/chart-bar'
import IPhTreeStructure from '~icons/ph/tree-structure'
import IPhPolygon from '~icons/ph/polygon'
import IPhInfo from '~icons/ph/info'
import IPhPencilSimple from '~icons/ph/pencil-simple'
import IPhGear from '~icons/ph/gear'
import IPhKeyboard from '~icons/ph/keyboard'

import { MODE_NAME } from '@/mode'
import { checkSearchOrder } from '@/router/guards/checkSearchOrder'
import { checkSearchSort } from '@/router/guards/checkSearchSort'
import { fillSearchRouteQuery } from '@/router/guards/fillSearchRouteQuery'
import { prefillSearchStore } from '@/router/guards/prefillSearchStore'
import { replaceSizeToPerPage } from '@/router/guards/replaceSizeToPerPage'
import { ROLE } from '@/enums/roles.js'

export const routes = [
  {
    path: '/',
    component: () => import('@/views/App'),
    children: [
      {
        name: 'landing',
        path: '',
        redirect: (to) => {
          if (to.query.index || to.query.indices) {
            return { name: 'search', query: to.query }
          }
          return { name: 'project.list' }
        }
      },
      {
        name: 'search',
        path: '',
        meta: {
          title: 'search.title',
          icon: markRaw(IPhMagnifyingGlass),
          docs: [
            {
              title: 'Search documents',
              path: 'usage/search-documents'
            },
            {
              title: 'Filter a documents',
              path: 'usage/filter-documents'
            },
            {
              title: 'Search with operators',
              path: 'usage/search-with-operators'
            },
            {
              title: 'Star a document',
              path: 'usage/star-documents'
            }
          ]
        },
        components: {
          default: () => import('@/views/Search/Search'),
          filters: () => import('@/views/Search/SearchFilters'),
          settings: () => import('@/views/Search/SearchSettings')
        },
        beforeEnter: [checkSearchSort, checkSearchOrder, prefillSearchStore, replaceSizeToPerPage, fillSearchRouteQuery],
        children: [
          {
            name: 'document',
            path: 'd/:index/:id/:routing?',
            alias: 'e/:index/:id/:routing?',
            component: () => import('@/views/Document/DocumentView/DocumentView'),
            props: true,
            meta: {
              title: 'document.title',
              docs: [
                {
                  title: 'Star a document',
                  path: 'usage/star-documents'
                },
                {
                  title: 'Tag a document',
                  path: 'usage/tag-documents'
                },
                {
                  title: 'Use keyboard shortcuts',
                  path: 'usage/use-keyboard-shortcuts'
                }
              ]
            }
          }
        ]
      },
      {
        name: 'search.saved.list',
        path: 'search/saved',
        meta: {
          icon: markRaw(IPhListChecks),
          title: 'searchSavedList.title'
        },
        components: {
          default: () => import('@/views/Search/SearchSaved/SearchSavedList/SearchSavedList'),
          settings: () => import('@/views/Search/SearchSaved/SearchSavedList/SearchSavedListSettings')
        }
      },
      {
        name: 'search.history.list',
        path: 'search/history',
        meta: {
          icon: markRaw(IPhClockCounterClockwise),
          title: 'searchHistoryList.title'
        },
        components: {
          default: () => import('@/views/Search/SearchHistory/SearchHistoryList/SearchHistoryList'),
          settings: () => import('@/views/Search/SearchHistory/SearchHistoryList/SearchHistoryListSettings')
        }
      },
      {
        name: 'entity.list',
        path: 'entities',
        meta: {
          icon: markRaw(IPhStack),
          title: 'entity.title',
          experimental: true
        },
        components: {
          default: () => import('@/views/Entity/Entity'),
          filters: () => import('@/views/Entity/EntityFilters'),
          settings: () => import('@/views/Entity/EntityListSettings')
        },
        children: [
          {
            name: 'entity.view',
            path: ':project/:id',
            props: true,
            component: () => import('@/views/Entity/EntityView/EntityViewPlaceholder')
          }
        ]
      },
      {
        name: 'task',
        path: 'tasks',
        components: {
          default: () => import('@/views/Task/Task'),
          settings: () => import('@/views/Task/TaskListSettings')
        },
        meta: {
          title: 'task.title',
          icon: markRaw(IPhRocketLaunch)
        },
        children: [
          {
            path: '',
            name: 'task.task-board-redirect',
            redirect: '/tasks/task-board'
          },
          {
            name: 'task.task-board',
            path: 'task-board',
            meta: {
              title: 'task.task-board.title',
              icon: markRaw(IPhDotsNine),
              settings: false
            },
            component: () => import('@/views/Task/TaskBoard/TaskBoard')
          },
          {
            name: 'task.entities',
            path: 'entities',
            meta: {
              title: 'task.entities.title',
              icon: markRaw(IPhUsersThree),
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            },
            children: [
              {
                name: 'task.entities.list',
                path: '',
                component: () => import('@/views/Task/TaskEntities/TaskEntitiesList'),
                meta: {
                  breadcrumb: false
                }
              },
              {
                name: 'task.entities.new',
                props: ({ query }) => ({ project: query.project }),
                path: 'new',
                component: () => import('@/views/Task/TaskEntities/TaskEntitiesNew'),
                meta: {
                  title: 'task.entities.new.title',
                  icon: markRaw(IPhPlus)
                }
              }
            ]
          },
          {
            name: 'task.documents',
            path: 'documents',
            meta: {
              title: 'task.documents.title',
              icon: markRaw(IPhFiles),
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            },
            children: [
              {
                name: 'task.documents.list',
                path: '',
                component: () => import('@/views/Task/TaskDocuments/TaskDocumentsList'),
                meta: {
                  breadcrumb: false
                }
              },
              {
                name: 'task.documents.new',
                path: 'new',
                component: () => import('@/views/Task/TaskDocuments/TaskDocumentsNew'),
                props: ({ query }) => ({ project: query.project }),
                meta: {
                  title: 'task.documents.new.title',
                  icon: markRaw(IPhPlus)
                }
              }
            ]
          },
          {
            name: 'task.batch-download',
            path: 'batch-download',
            meta: {
              title: 'task.batch-download.title',
              icon: markRaw(IPhDownloadSimple)
            },
            children: [
              {
                name: 'task.batch-download.list',
                path: '',
                component: () => import('@/views/Task/TaskBatchDownload/TaskBatchDownloadList'),
                meta: {
                  breadcrumb: false
                }
              }
            ]
          },
          {
            name: 'task.batch-search',
            path: 'batch-search',
            meta: {
              title: 'task.batch-search.title',
              icon: markRaw(IPhListMagnifyingGlass)
            },
            children: [
              {
                path: '',
                name: 'task.batch-search.list',
                component: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchList'),
                meta: {
                  breadcrumb: false,
                  icon: markRaw(IPhListMagnifyingGlass)
                }
              },
              {
                name: 'task.batch-search.new',
                path: 'new',
                component: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchNew'),
                meta: {
                  title: 'task.batch-search.new.title',
                  icon: markRaw(IPhPlus),
                  docs: [
                    {
                      title: 'How to use batch searches',
                      path: 'all/batch-search-documents'
                    }
                  ]
                }
              },
              {
                path: ':indices/:uuid/edit',
                name: 'task.batch-search.edit',
                props: true,
                component: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchEdit'),
                meta: {
                  title: 'task.batch-search.edit.title'
                }
              },
              {
                path: ':indices/:uuid',
                props: true,
                name: 'task.batch-search-results.list',
                components: {
                  default: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchResultList'),
                  settings: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchQueryResultListSettings')
                },
                meta: {
                  title: 'task.batch-search-results.list.title'
                }
              },
              {
                path: ':indices/:uuid/queries',
                props: true,
                name: 'task.batch-search-queries.list',
                components: {
                  default: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchQueryList'),
                  settings: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchQueryListSettings')
                },
                meta: {
                  title: 'task.batch-search-queries.list.title',
                  icon: null
                }
              },
              {
                path: ':indices/:uuid/:query',
                props: true,
                name: 'task.batch-search-queries.show',
                components: {
                  default: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchQueryResultList'),
                  settings: () => import('@/views/Task/TaskBatchSearch/TaskBatchSearchQueryResultListSettings')
                },
                meta: {
                  title: 'task.batch-search-results.show.title'
                }
              }
            ]
          }
        ]
      },
      {
        path: 'projects',
        name: 'project',
        meta: {
          icon: markRaw(IPhCirclesThreePlus),
          title: 'projects.title'
        },
        components: {
          default: () => import('@/views/Project/Project'),
          settings: () => import('@/views/Project/ProjectList/ProjectListSettings')
        },
        children: [
          {
            path: '',
            name: 'project.list',
            components: {
              default: () => import('@/views/Project/ProjectList/ProjectList')
            },
            meta: {
              icon: markRaw(IPhDotsNine),
              title: 'appSidebar.allProjects'
            }
          },
          {
            name: 'project.new',
            path: 'new',
            components: {
              default: () => import('@/views/Project/ProjectNew')
            },
            meta: {
              icon: markRaw(IPhPlus),
              title: 'projectNew.title',
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            }
          },
          {
            name: 'project.view',
            path: ':name',
            props: true,
            component: () => import('@/views/Project/ProjectView/ProjectView'),
            meta: {
              icon: null,
              title(core) {
                try {
                  return core.findProject(core.route.params.name).label
                }
                catch {
                  return null
                }
              }
            },
            children: [
              {
                name: 'project.view.overview',
                path: '',
                props: true,
                component: () => import('@/views/Project/ProjectView/ProjectViewOverview/ProjectViewOverview'),
                meta: {
                  breadcrumb: false
                },
                children: [
                  {
                    name: 'project.view.overview.insights',
                    path: '',
                    props: true,
                    component: () =>
                      import('@/views/Project/ProjectView/ProjectViewOverview/ProjectViewOverviewInsights'),
                    meta: {
                      icon: markRaw(IPhChartBar),
                      title() {
                        return 'Insights'
                      }
                    }
                  },
                  {
                    name: 'project.view.overview.paths',
                    path: 'paths',
                    props: true,
                    component: () => import('@/views/Project/ProjectView/ProjectViewOverview/ProjectViewOverviewPaths'),
                    meta: {
                      icon: markRaw(IPhTreeStructure),
                      title() {
                        return 'Paths'
                      }
                    }
                  },
                  {
                    name: 'project.view.overview.graph',
                    path: 'graph',
                    props: true,
                    component: () => import('@/views/Project/ProjectView/ProjectViewOverview/ProjectViewOverviewGraph'),
                    meta: {
                      icon: markRaw(IPhPolygon),
                      title() {
                        return 'Graph'
                      }
                    }
                  },
                  {
                    name: 'project.view.overview.details',
                    path: 'details',
                    props: true,
                    component: () =>
                      import('@/views/Project/ProjectView/ProjectViewOverview/ProjectViewOverviewDetails'),
                    meta: {
                      icon: markRaw(IPhInfo),
                      title() {
                        return 'Details'
                      }
                    }
                  },
                  {
                    name: 'project.view.overview.history',
                    path: 'history',
                    props: true,
                    component: () =>
                      import('@/views/Project/ProjectView/ProjectViewOverview/ProjectViewOverviewHistory'),
                    meta: {
                      icon: markRaw(IPhClockCounterClockwise),
                      title: 'projectViewOverview.nav.history'
                    }
                  }
                ]
              },
              {
                name: 'project.view.edit',
                path: 'edit',
                props: true,
                component: () => import('@/views/Project/ProjectView/ProjectViewEdit/ProjectViewEdit.vue'),
                redirect: { name: 'project.view.edit.details' },
                meta: {
                  icon: markRaw(IPhPencilSimple),
                  title: 'projectViewEdit.title',
                  allowedRole: ROLE.PROJECT_ADMIN,
                  projectParam: 'name'
                },
                children: [
                  {
                    name: 'project.view.edit.details',
                    path: 'details',
                    props: true,
                    component: () => import('@/views/Project/ProjectView/ProjectViewEdit/ProjectViewEditDetails.vue'),
                    meta: {
                      breadcrumb: false,
                      settings: false
                    }
                  },
                  {
                    name: 'project.view.edit.banners',
                    path: 'banners/:bannerId?',
                    props: true,
                    component: () => import('@/views/Project/ProjectView/ProjectViewEdit/ProjectViewEditPathBanners/ProjectViewEditPathBanners.vue'),
                    meta: {
                      breadcrumb: false,
                      settings: false
                    }
                  },
                  {
                    name: 'project.view.edit.users',
                    path: 'users',
                    props: true,
                    components: {
                      default: () => import('@/views/Project/ProjectView/ProjectViewEdit/ProjectViewEditUsers.vue'),
                      settings: () => import('@/views/Project/ProjectView/ProjectViewEdit/ProjectViewEditUsersSettings.vue')
                    },
                    meta: {
                      breadcrumb: false,
                    }
                  }
                ]
              }
            ]
          }
        ]
      },
      {
        name: 'settings',
        path: '/settings',
        meta: {
          title: 'settings.title',
          icon: markRaw(IPhGear)
        },
        component: () => import('@/views/Settings/SettingsView/SettingsView'),
        children: [
          {
            name: 'settings.redirect',
            path: '',
            redirect: '/settings/appearance'
          },
          {
            name: 'settings.general',
            path: 'general',
            component: () => import('@/views/Settings/SettingsView/SettingsViewGeneral'),
            meta: {
              title: 'settings.general.title',
              breadcrumb: false,
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            }
          },
          {
            name: 'settings.appearance',
            path: 'appearance',
            component: () => import('@/views/Settings/SettingsView/SettingsViewAppearance'),
            meta: {
              title: 'settings.appearance.title',
              breadcrumb: false
            }
          },
          {
            name: 'settings.languages',
            path: 'languages',
            component: () => import('@/views/Settings/SettingsView/SettingsViewLanguages'),
            meta: {
              title: 'settings.languages.title',
              breadcrumb: false
            }
          },
          {
            name: 'settings.plugins',
            path: 'plugins',
            component: () => import('@/views/Settings/SettingsView/SettingsViewAddons'),
            props: {
              addonsType: 'plugin'
            },
            meta: {
              title: 'settings.addons.extension.title',
              breadcrumb: false,
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            }
          },
          {
            name: 'settings.extensions',
            path: 'extensions',
            component: () => import('@/views/Settings/SettingsView/SettingsViewAddons'),
            props: {
              addonsType: 'extension'
            },
            meta: {
              title: 'settings.addons.plugin.title',
              breadcrumb: false,
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            }
          },
          {
            name: 'settings.api',
            path: 'api',
            component: () => import('@/views/Settings/SettingsView/SettingsViewApi'),
            meta: {
              title: 'settings.api.title',
              breadcrumb: false,
              allowedModes: [MODE_NAME.SERVER]
            }
          },
          {
            name: 'settings.users',
            // Opens a modal over the list: /users/create, or /users/(edit|manage|delete)/<uid>
            path: 'users/:action(create|edit|manage|delete)?/:uid?',
            component: () => import('@/views/Settings/SettingsView/SettingsViewUsers'),
            meta: {
              title: 'settings.users.title',
              breadcrumb: false,
              allowedModes: [MODE_NAME.SERVER]
            }
          },
          {
            name: 'settings.snapshots',
            path: 'snapshots',
            component: () => import('@/views/Settings/SettingsView/SettingsViewSnapshots'),
            meta: {
              title: 'settings.snapshots.title',
              breadcrumb: false,
              allowedModes: [MODE_NAME.LOCAL, MODE_NAME.EMBEDDED]
            }
          }
        ]
      },
      {
        name: 'shortcuts',
        path: '/shortcuts',
        component: () => import('@/views/Shortcuts/ShortcutsView/ShortcutsView'),
        meta: {
          title: 'shortcutsView.title',
          icon: markRaw(IPhKeyboard)
        }
      },
      {
        name: 'document-standalone',
        path: '/ds/:index/:id/:routing?',
        alias: '/dm/:index/:id/:routing?',
        component: () => import('@/views/Document/DocumentStandalone'),
        props(route) {
          return { ...route.params, ...route.query }
        },
        meta: {
          title: 'document.title'
        }
      }
    ]
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/Login/Login'),
    meta: {
      skipsAuth: true,
      title: 'login.title'
    }
  },
  {
    name: 'error',
    path: '/:pathMatch(.*)*',
    component: () => import('@/views/Error/Error'),
    props: () => {
      const { title, description, error, code, details, reason } = window.history?.state ?? {}
      return { title, description, error, code, details, reason }
    },
    meta: {
      skipsAuth: true,
      title: 'error.title'
    }
  }
]

export default { routes }

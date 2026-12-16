pipeline {
    agent any

    options {
        buildDiscarder(logRotator(numToKeepStr: '15'))
        disableConcurrentBuilds()
        timestamps()
    }

    triggers {
        // 每 2 分钟轻量检查一次 GitHub main 分支是否有新提交（无需公网 Webhook 也能自动触发）
        pollSCM('H/2 * * * *')
        // 同时兼容 GitHub Webhook 推送秒级触发（https://jenkins.mthgh.icu/github-webhook/）
        githubPush()
    }

    parameters {
        string(
            name: 'DEPLOY_DIR',
            defaultValue: '/www/wwwroot/echo-app',
            description: '服务器静态站点目录（宝塔路径）'
        )
        booleanParam(
            name: 'REBUILD_DIST',
            defaultValue: false,
            description: '勾选则在 Jenkins 机上重新 npm run build；默认直接部署 Git 中已提交的 dist/'
        )
    }

    stages {
        stage('检出代码') {
            steps {
                checkout([
                    $class: 'GitSCM',
                    branches: [[name: '*/main']],
                    userRemoteConfigs: [[url: 'https://github.com/tuletule555/echo-app.git']]
                ])
                sh 'git log -1 --oneline'
            }
        }

        stage('可选构建 dist') {
            when {
                expression { return params.REBUILD_DIST }
            }
            steps {
                sh '''
                    set -e
                    npm ci
                    npm run build
                '''
            }
        }

        stage('校验 dist 产物') {
            steps {
                sh '''
                    set -e
                    if [ ! -f dist/index.html ]; then
                        echo "ERROR: dist/index.html 不存在，请先本地构建并提交 dist/ 或勾选 REBUILD_DIST"
                        exit 1
                    fi
                    ls -la dist
                '''
            }
        }

        stage('同步 dist 到服务器目录') {
            steps {
                sh '''
                    set -e
                    TARGET="${DEPLOY_DIR}"
                    mkdir -p "${TARGET}"

                    if command -v rsync >/dev/null 2>&1; then
                        # 保护宝塔面板默认创建的 .user.ini (chattr +i 锁) 与 SSL 证书验证目录 .well-known
                        rsync -av --delete \
                            --exclude='.user.ini' \
                            --exclude='.htaccess' \
                            --exclude='.well-known' \
                            dist/ "${TARGET}/"
                    else
                        find "${TARGET}" -mindepth 1 -maxdepth 1 \
                            ! -name '.user.ini' \
                            ! -name '.htaccess' \
                            ! -name '.well-known' \
                            -exec rm -rf {} +
                        cp -a dist/. "${TARGET}/"
                    fi

                    # 写入当前部署版本标识，便于排查
                    git rev-parse --short HEAD > "${TARGET}/.deploy-commit" || true
                    echo "部署完成 -> ${TARGET} ($(git rev-parse --short HEAD))"
                '''
            }
        }
    }

    post {
        success {
            echo "Echo dist 已成功同步至 ${params.DEPLOY_DIR}"
        }
        failure {
            echo "部署失败，请检查 Jenkins 运行用户对 ${params.DEPLOY_DIR} 是否有写入权限（例如将 jenkins 加入 www 组或授予写权限）"
        }
    }
}

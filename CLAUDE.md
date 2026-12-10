# stfworkbench

前后端分离的工作台项目，由两个**独立**的子项目组成（非 monorepo，无根级构建）：

| 目录 | 角色 | 技术栈 |
|---|---|---|
| `stfworkbench-vue/` | 前端 | Vue 3.5 + Vite 8 + TypeScript 6 |
| `workbench-server/` | 后端 | Spring Boot 4.1.1 + Java 17 + Maven |

## 当前状态

**七条链路已打通：注册 → 登录 → 首页、每日计划（增删改查 + 勾选 + 拖动排序 + 回顾）、
生日纪念日（增删改查 + 首页提前提醒）、备忘录（分页 + 关键词搜索 + 详情）、
每日消费（增删改查 + 区间/分类筛选 + 分类饼图 + 月度折线图）、
课程表（学期 + 每周网格 + 周次导航 + 单双周 + 首页今日课程）、
每日新闻（第三方抓取 + 定时任务 + 只读列表 + 首页卡片）。
首页由 `GET /api/dashboard` 一次聚合今日计划 + 今日课程 + 临近生日 + 备忘条数 + 今日消费 + 最新新闻**。

前端共 **7 个页面**（首页 + 六个业务模块），**这 7 页都已做窄屏（≤768px）适配**：
侧边栏缩成 56px 图标栏、各页窄屏规则、触屏下操作按钮一律显形。
**窄屏这一块只动了前端**，后端一行没改（链子里 course / news 两支动过后端，
那是模块本身，与窄屏无关）。

视觉在之后按 **iOS 26「液态玻璃」** 重做：系统蓝 `#007AFF`、默认跟随系统深浅色
（侧栏可手动切「跟随系统 / 浅色 / 深色」三态）、玻璃只给外壳
（侧栏 / 页头 / 弹窗 / 浮层），内容卡片用半透明常规材质。
仍然**只动前端**，路由、数据流、接口一个没变。材质边界、字阶与深色约定见「前端」一节。

合并进度：**链子六支已全部合回 `main`（`333183a`，PR #2）**，到此收口。
其后只有文档收尾（PR #3、#4 两条），与链子无关。
链子顺序（当时按此走，现已走完）：

`feature/course` → `feature/news` → `feature/mobile` → `feature/font-scale`
→ `fix/frontend-async-errors` → `docs/consistency-fixes`

顺序换不得的几条理由留在这里，将来再排链式分支时同理：新闻接在课程表后面
（按 `db/schema.sql` 顶部的表 → 分支对照表，`wb_news` 属于这一支）；
窄屏适配要改到新闻页和课程表页，排在它们之后；字号那条调的又是窄屏定下来的
那批值；异步 catch 那条改的正是字号分支上的代码。

各支**合并后即删**，本地已清干净；**远端还留着几条已合并的文档分支没删
（`docs/` 开头的那几条），是有意保留的，不是漏删** —— 别去动它们，
也别拿"远端只有 `main` 一支"当待办。想知道此刻还剩哪些，看
`git ls-remote --heads origin`。

> 这里**不点具体是哪几条**：点过一次（写的是"只有 `docs/merge-progress` 一条"），
> 当天 PR #4 的 `docs/main-tip` 又合进来没删，那句话就变成了假的，
> 而假话不会报错，只会让人照着一个不存在的数量去清点。

> 这一段**只写死链子合回的那个号 `333183a`**：它是"链子走完了没有"的答案，且不会再变。
> **`main` 当前的尖端一律不写** —— 它每合并一次就变，连"专门来更新这个数字"的文档提交
> 本身都会把它顶掉（写下的 `e3c414c` 当天就被 PR #4 顶成了 `0bd2a61`）。
> 要知道 main 停在哪，看 `git log -1 origin/main`。各支的号不写，理由相同。

后端：

- Web 层用 `spring-boot-starter-webmvc` —— Spring Boot 4 里 `spring-boot-starter-web` 已标记废弃
- 持久层 MyBatis-Plus 3.5.17。starter 名是 `mybatis-plus-spring-boot4-starter`，
  且**必须**另加 `mybatis-plus-jsqlparser`，否则分页与数据隔离插件运行时会找不到类
- **Jackson 用的是第 3 代**（包名 `tools.jackson`，定制器是 `JsonMapperBuilderCustomizer`）。
  唯一的例外是注解包，仍是 `com.fasterxml.jackson.annotation`。注意 `jjwt-jackson`
  会拖进一个 Jackson 2，那是 JWT 内部用的，别混用
- 认证为 JWT + BCrypt；数据隔离靠 `MybatisPlusConfig` 的租户插件自动注入 `user_id` 条件，
  业务代码里**不要**手写 `user_id` 过滤。拦截器顺序不能颠倒：隔离必须在分页之前
- **`@MapperScan` 必须留在 `MybatisPlusConfig` 上，不要挪到启动类。**
  切片测试（`@JsonTest` / `@WebMvcTest`）沿包向上会找到启动类当配置类，而切片不装配
  MyBatis；`@MapperScan` 一旦在启动类，切片就会因找不到 `SqlSessionFactory` 而启动失败，
  报错却是一句和被测内容无关的 "Property 'sqlSessionFactory' or 'sqlSessionTemplate' are required"。
  普通 `@Configuration` 会被切片排除，所以放在 `MybatisPlusConfig` 里是安全的
- 建表脚本 `workbench-server/src/main/resources/db/schema.sql`，**不会自动执行**，需手动运行
- **带 `user_id` 的实体一律不要写 `userId` 属性**（见 `PlanTask`）。租户插件只在
  INSERT 时补**列清单里没有**的列；实体一旦带 `userId`，MyBatis-Plus 会把它写进列清单，
  拦截器见状就不再补 —— 于是"谁把 `userId` 赋错值就写进谁名下"，成了绕过隔离的越权通道
- **清空字段必须用 `LambdaUpdateWrapper` 显式 `.set(..., null)`**，不能用 `updateById`。
  MyBatis-Plus 默认字段更新策略是 `NOT_NULL`，null 字段会被**跳过**而非写进 SQL ——
  每日计划取消勾选时 `completed_time` 正是靠这一点才能清回 null
- **每日计划的排序只有一个写入口 `PUT /api/plan-task/order`**，`PUT /{id}` 的入参里
  刻意**没有** `sortOrder`。它收的是当天的**完整** id 列表（顺序即新顺序），
  少传 / 多传 / 有重复一律 400 —— 少传的几条会保留原值插在中间，得到一个用户没预期的
  顺序却不报错，与 `SemesterServiceImpl` 里"改小 `totalWeeks` 时有课落到范围外就拒绝"
  是同一种取舍：**宁可让用户刷新一次，也不要静默给出一个错的顺序**。
  400 的消息刻意笼统（"任务列表已变化，请刷新后重试"），别人的 id / 不存在的 id
  走到这里都是同一句话，不泄露任何一条是否存在。路径 `order` 是字面量，
  不会被 `PUT /{id}` 吃掉 —— Spring 匹配时字面量优先于模板
- **新建任务的 `sortOrder` 取当天的 `max + 1`**（`PlanTaskServiceImpl#nextSortOrder`），
  不是写死 `0`。写死 `0` 的年代靠"同值之间再按 id 升序"才**碰巧**等价于"追加到末尾"，
  前提是当天排序值全是 0；拖动排序一旦把它改成 0/1/2…，新任务就会落到**第 2 位**。
  这类"靠两个字段的巧合凑出正确行为"的写法，加一个会改其中之一的特性就会垮，
  而垮的时候不报错
- **`createTime` / `updateTime` 一律要带
  `@TableField(updateStrategy = FieldStrategy.NEVER)`**（凡声明了这两个字段的实体一律要有；
  八个实体里只有 `News` 没有 `updateTime`，因为那张缓存表没有任何 UPDATE 路径）。
  列定义里写着 `ON UPDATE CURRENT_TIMESTAMP` 看着像"库里自己会维护"，但这条规则
  **只在那一列没被显式赋值时才生效**；而 `updateById(实体)` 会把每个非 null 字段都写进 SET，
  其中就有刚从库里读出来的旧时间戳 —— 于是 MySQL 把你给它的旧值写回去，自动更新轮不上。
  症状是"改完保存，列表上的时间纹丝不动"，用户以为没保存上；
  它不报错，现有的 `updateTime >= createTime` 断言也照样满足，所以**一条用例都不会红**。
  `EntityTimestampConventionTest` 是为此加的结构性守卫：扫 `@TableName` 注解找出全部实体，
  凡是声明了这两个字段的都必须带这个注解，漏一个就点名报出来
- 未查到（含"存在但属于别人"）统一返回 **404 而非 403**：403 等于确认该 id 存在，
  而主键连续自增，这就成了存在性探测点
- 全局异常处理器里**路径找不到、方法不对各有专门的出口**（404 `接口不存在` /
  405 `该接口不支持这个请求方法`，且 405 带 `Allow` 响应头）。不接住它们，
  两者都会落到兜底的 500 + 一条 ERROR 堆栈 —— 于是"前端把 URL 拼错了"看起来像后端崩了，
  排查方向直接反了。加这两个 `@ExceptionHandler` 之前实测过一次：
  `/api/nope` 与 `GET /api/semester/{id}` 都在 `run.log` 里各留了一条"未预期的异常"
- **但那条 404 出口未登录时够不着 —— 已实测，别照着 401 去查代码**。
  未登录打 `/api/nope` 拿到的是 **401 不是 404**：`/api/**` 上的 JWT 拦截器先跑，
  而不存在的路径会落到**静态资源处理器**（映射在 `/**`）上 —— 那是个正常处理器，
  于是拦截器照常执行，`NoResourceFoundException` 是它找不到资源时才抛的，
  全局异常处理器根本没机会介入。
  **两个出口的抛出时机不同，这才是关键**：

  | 出口 | 抛在哪一步 | 拦截器之前还是之后 | 未登录时的结果 |
  |---|---|---|---|
  | 404 `接口不存在` | **处理器执行**阶段 | 之后 | 先被挡成 **401** |
  | 405 `该接口不支持这个请求方法` | **查找处理器**阶段 | 之前 | 照样 **405** |

  所以"路径不存在返回 404"只对**已登录**的请求成立。这不是要修的行为：
  404 那条出口本身没坏（登录后打 `/api/nope` 就是 404），
  而未登录一律 401 正好不向陌生人确认"这个路径存不存在"
- body 里的 `code` **必须和 HTTP 状态码一致**（见 `ResultCode`）。第一版的
  `handleMethodNotSupported` 回了 HTTP 405 而 body 里写着 `400`（复用了 `BAD_REQUEST`），
  违反了本类开头的约定，所以补了 `METHOD_NOT_ALLOWED(405, ...)` 而不是将就
- **业务意义上的"今天"一律用 `common/util/WorkbenchTime.today()`**，别在模块里各写一个
  `ZoneId.of("Asia/Shanghai")`。各处自己定义时，每个模块单看都对，跨模块却会漂 —— 这种
  不一致极难查，因为没有任何一处是"错"的
- **生日/纪念日只存 `month` + `day`，不存年份**（每年重复，年份没有意义）。代价是"下一次
  是哪天"必须算：见 `common/util/YearlyRecurrence`，这件事在 SQL 里做不了 —— 12 月看 1 月的
  生日若按月份大小比较，会得出"已经过了 359 天"。2 月 29 日在平年**退到 2 月 28 日**，
  不跳到 3 月 1 日：提醒这个场景里"提前想到"比"事后想起"有用
- **`daysUntil` / `nextDate` 由后端算好返回**（`/api/anniversary/upcoming`），前端不许自己推。
  前端再算一遍就多出一个可能与后端分叉的口径，而生日差一天没人会当成 bug 报上来
- **分页接口返回 `PageResult`，不要直接返回 MyBatis-Plus 的 `Page`**（见 `common/result/PageResult`）。
  `Page` 的 JSON 里带着 `orders` / `optimizeCountSql` / `searchCount` 这些实现细节，
  一旦序列化出去就成了对外契约，以后想换持久层都换不掉
- **分页参数要自己夹到合法范围**，别指望 MyBatis-Plus 兜底：它对 `size < 0` 的处理是
  "不再改写 SQL"，也就是**不翻页、整表捞出来**，而不是"取 0 条"。
  这类"库替你容错"的行为方向恰好是危险的那一边（见 `MemoServiceImpl#page`）
- **写接口（POST / PUT）必须回读一次再返回**：凡是由数据库定的值，MyBatis-Plus 插完
  **不会**带回实体，直接把实体转 VO 就得到一份自相矛盾的数据（POST 说 `createTime: null`，
  紧接着 GET 同一个 id 却有值）。已知有两类：
  - 时间戳 —— `create_time` / `update_time` 由 `DEFAULT CURRENT_TIMESTAMP` 填。
    `MemoServiceImpl#create` 因此插完再查一次
  - **`DECIMAL(10,2)` 的小数位** —— 传 `10.5` 存进去是 `10.50`，而实体里那份仍是 scale=1 的
    `10.5`。这个比时间戳那条更隐蔽：**数值是相等的**，端到端跑一遍都不觉得哪里不对，
    只有 JSON 原文里才看得出两种写法。断言得用 `toPlainString()`，
    `isEqualByComparingTo` 会认为两者相等，正好把要验的放过去
- 备忘录的搜索条件是 `title LIKE ? OR content LIKE ?`。这里的 `and(w -> ...)` **不是**在
  堵一个现成的漏洞 —— 曾以为会被 AND/OR 优先级吃掉 `user_id`，实测不成立：
  MyBatis-Plus 的 `NormalSegmentList.childrenSqlSegment()` 无条件给整段条件套括号（3.5.1 起如此）。
  留着它是防"这层括号是没写进文档的实现细节"。完整说明见 `MemoServiceImpl#page` 的注释
- 关键词搜索**没有转义 LIKE 通配符**：搜 `%` 会命中自己的全部记录。
  隔离仍然成立（看到的还是自己的），所以当成已知行为记着即可，不算漏洞
- **`GET /api/dashboard` 一行 SQL 都不写**，六个字段分别调
  `PlanTaskService#listByDate` / `CourseService#listOnDate` / `AnniversaryService#upcoming` /
  `MemoService#count` / `ExpenseService#sumOf` / `NewsService#latestToday`。
  在这一层自己拼 wrapper 就会有第二份"哪些日子算即将到来"的判断 —— 两份都能跑、
  都不会报错，只在某天悄悄给出不同的天数。聚合省的是**前端那几次 HTTP 往返**，
  不是后端的一次查询。往首页加卡片时往 `DashboardVO` 加字段，别让前端再发一个请求
- **`ExpenseService#sumOf` 是把 `summaryByCategory` 的结果加起来**，不另写一条
  `SUM(amount)`。分组本身就是一次查询，这里省的不是查询次数，而是"哪些行该被算进来"
  只有一处判断 —— 两条路径各写一遍，将来只给一侧加了条件，两边给出的合计数就会不一样，
  而差几毛钱没有人会当成 bug 报上来
- `TodayPlanVO#of(tasks)` 里的 `total` / `completed` 由入参**推导**，不让调用方传。
  分开传就有"tasks 里 5 条、total 写着 4"的可能，而这种错不抛异常，
  只是首页的分母悄悄不对。由一处推导，矛盾在结构上就发生不了
- `MemoServiceImpl#count` 用的是 `selectCount(null)`，**代码里一个谓词都没有** ——
  隔离与逻辑删除全靠拦截器，和 `AnniversaryServiceImpl#upcoming` 属于同一类
  "看不见条件"的查询。这类路径在本仓库一律要单独钉一条用例
- 消费的分类：**写的时候严，筛的时候松**。写入时 `category` 必须在
  `common/ExpenseCategory` 里预置的 6 个内（trim 之后比对），
  非法值 400 且提示里列出**当前**的合法取值（从枚举现推，不抄字面量）；
  而筛选参数里的 `category` 不做校验，非法值就是"查不到"。这是个刻意的差异：
  写入的值要落库，筛选只是个查询条件，"没有匹配"本身就是正当答案。
  统一成一样的话，用户在下拉框里试错会一直撞红字
- 两张图的补零策略**恰好相反**，都是有意的：按月趋势**恒 12 项**、空月份补 `0.00`
  （折线图横轴要是完整时间轴，缺月份会把 3 月直接连到 7 月，看着像"稳步增长"）；
  按分类**不补零**（补了饼图会多出几块永远为 0 的扇区，图例被撑长，
  真正花过钱的分类反而挤在一起）。补零一律在后端做，前端不许自己拼月份
- `summaryByMonth` 的 `year` 越界（不在 `1900..9999`）要报**业务异常**，
  不能直接交给 `LocalDate.of` —— 那会抛 `DateTimeException`，归到 500 去
- 汇总 SQL 用 `MONTH(expense_date)` 而不是 `DATE_FORMAT(..., '%Y-%m')`：
  年份已由入参定死，SQL 里没必要再拼一次前缀，顺带让这段 wrapper 不含任何字面量
  （引号、`%`），而 MyBatis-Plus 对传进 wrapper 的字符串是做注入检查的
- **学期的 `startDate` 必须是第 1 周的周一**（`SemesterServiceImpl#requireMonday`）。
  整张课表按 `startDate + (第 N 周 - 1) * 7 + (星期几 - 1)` 换算每一天的日期，
  基准若不是周一，整个学期整体偏几天 —— 而它显示出来**仍然是一张看着完全正常的课表**。
  只报错、**不替用户挪到最近的周一**：日期被悄悄改掉比报错难查得多
- 跨表的两条"宁可让用户多操作一步"的规则都在 `SemesterServiceImpl`：
  **有课程时不许删学期**，以及**改小 `totalWeeks` 时若有课的 `endWeek` 落到范围外就拒绝**
  （提示里点名哪几门课）。第二条接口清单里原本没写，是照着第一条补的 ——
  不挡的话，排在第 18 周的课既没被删、也不再显示在任何一格上，数据还在库里但从此看不见
- **`CourseServiceImpl#requireOwnedSemester` 是本模块安全上最要紧的一处**：
  租户插件管 `wb_course.user_id`，但管不到 `semester_id` 指向谁。少了它，
  拿着别人的学期 id 就能把自己的课塞进别人的课表（`CourseIsolationTest#createRejectsAnotherUsersSemester` 钉的就是这条）
- **`CourseServiceImpl#listOnDate` 用 `semesterMapper.selectList(null)` 取全部学期**，
  再在 Java 里筛出包含今天的那一个 —— SQL 里**一个字都没有**，隔离全靠拦截器。
  和 `AnniversaryServiceImpl#upcoming` / `MemoServiceImpl#count` 属于同一类
  "看不见条件"的查询，所以单独有隔离用例
- **`CourseTime` 是"哪些课算这一周"的唯一后端实现**（`occursOnWeek`），
  前端 `types/course.ts` 里那份是它的镜像 —— 翻周是纯前端行为，
  后端只有一个 `listOnDate` 管"今天"。两处判反的表现是"单周的课在第 4 周显示出来"，
  界面不报错，只是那门课不该在。要改就两边一起改
- **`wb_news` 是全项目唯一一张不带 `user_id` 的表，而且这是本该如此**：新闻是所有用户
  共享的一份缓存，不是谁的私有数据（`wb_user` 不带是因为它本身就是用户表）。两张表并列在
  `MybatisPlusConfig#TABLES_WITHOUT_USER_ID` 里。**于是这个模块的隔离用例方向与其余七个
  恰好相反** —— 别的模块验"别人的不能漏进来"，它验"两个用户拿到的必须是同一份"
  （`NewsServiceTest#newsIsSharedAcrossUsers`）。照抄别的模块的用例模板会把这条写反，
  而写反了照样全绿：新账号看到空列表，在"该隔离"的模块里是正确表现
- **第三方接口的成败要看 body 里的 `error_code`，不能看 HTTP 状态码。**
  **已实测过**：拿一个无效 key 打 `v.juhe.cn/toutiao/index`，返回的是
  **HTTP 200 + `error_code=10001`**，`reason` 里才写着原因的
  （见 `JuheNewsSourceClient`）。只认状态码的话，一次失败的抓取会被记成"成功 0 条"，
  真正的失败原因一直在 body 里没人看
- `result.data` **可能是 null**（接口正常、当天就是没内容）。这要当成空列表，
  不能当异常 —— "抓取失败"（抛异常、跳过这一轮并记 warn）和"这次没有新闻"
  （正常，什么都不写）是两件事，混成一件会让空内容的日志一直报错
- **定时任务线程上没有登录态**：`NewsFetchJob` 跑在 `scheduling-1` 上，
  而租户插件的 `UserContext.require()` 是抛 401 的 —— 所以后台任务**只能**访问
  `TABLES_WITHOUT_USER_ID` 里的表。把 `wb_news` 从那个集合里摘掉试过一次：
  `NewsServiceTest` 12 条里 10 条当场变红，**且红成两种互不相干的样子** ——
  没设 `UserContext` 的报 `未登录或登录已过期`（栈顶落在 `NewsServiceImpl` 里，
  看着像认证出了 bug），设了 `UserContext` 的报 `BadSqlGrammar`（没有 `user_id` 列）。
  两种都不会指向真正的原因
- **`@EnableScheduling` 放在独立的 `SchedulingConfig` 上，不要放启动类** ——
  理由与 `@MapperScan` 留在 `MybatisPlusConfig` 完全相同：切片测试沿包向上会把启动类
  当配置类捡走，而切片不装配调度
- **启动完成后也会补抓一次**（`NewsFetchJob#fetchOnStartup`，监听 `ApplicationReadyEvent`），
  与 cron 那一轮复用同一个 `fetch()`：appkey 缺失时安静跳过、失败只记一条 warn。
  它发生在 Web 服务器就绪**之后**，抓取的 5s/10s 超时不会拖慢启动。
  代价是每次启动多一次第三方请求（写入仍按当天去重，不会多行），配额紧张时可用
  `workbench.news.fetch-on-startup=false` 关掉；**测试环境已默认关掉**
  （`src/test/resources/application.properties`），否则 `@SpringBootTest` 会拿着
  `JUHE_NEWS_KEY` 真去调付费接口
- **未配置 `JUHE_NEWS_KEY` 不影响启动**，只是每轮抓取记一条 DEBUG 然后跳过。
  这与 `JWT_SECRET` 缺了就启动失败**刻意相反**，看着像前后矛盾，其实各有理由：
  JWT 密钥没有安全默认值可取（猜得出的密钥等于没有认证），而新闻源没配就是没配，
  登进去少一张卡片远比服务起不来合适
- **抓取靠"当天去重"保证幂等**（`NewsServiceImpl#refresh` 的 `existingTitlesOn`）：
  cron 每小时一次，不去重的话同一条新闻一天写 24 遍，列表上全是重复条目。
  去重键是 `(fetch_date, title)`，**库里没有唯一键兜底**（`wb_news` 只有
  `idx_fetch_date` 一个索引），所以这段判重是唯一的一道防线，不要以为数据库会拦。
  跨天不比对：`fetch_date` 不同本来就是两行
- **超长的三个字段一律截断而不是丢掉这一条**（`NewsServiceImpl#clip`，宽度抄 `schema.sql`）。
  MySQL 严格模式下超长会让**整条 INSERT** 失败，为了一条标题长的新闻
  把同批另外几十条一起丢掉是最不划算的；截掉尾巴的那条至少还点得开
- `GET /api/news` 是**只读**的：没有刷新接口。聚合数据的免费额度是有限的，
  一个"立即刷新"按钮就是一个人人可点的放大器；抓取交给后台任务，前端只负责看

测试（`./mvnw test`，需先设 `DB_PASSWORD` 与 `JWT_SECRET`，因为要连真实 MySQL）：

- `DataIsolationTest` —— **数据隔离的回归测试**，安全底线。用一张临时探针表
  （`wb_isolation_probe`，由测试自己建）验证：不写任何 `user_id` 条件时，
  增删查改是否仍被限定在当前用户内，包括"拿别人的主键查"这种越权场景。
  新增带 `user_id` 的表后，应照着它补用例
- `PlanTaskIsolationTest` —— 同一件事，但验的是**真实实体与 Mapper 接上拦截器之后**
  是否也有效（探针表证明机制可用，它证明本模块确实用上了）。数据用原生 `JdbcTemplate`
  带显式 `user_id` 种入，绕开 MyBatis —— 若改用 Mapper 插，拦截器一失效就会在**插入**
  阶段抛 NOT NULL，测试红了却红在错误位置，读改写删的越权断言根本没跑过。
  拖动排序之后另加了两条：`updateWrapperCannotModifyAnotherUsersRow` 钉的是
  `update(null, wrapper)` 这个形状（重排写回用的就是它，与 `updateById` **不是同一条
  SQL 拼装分支**，只覆盖其中一条就是一条静默的越权通道）；`reorderCannotTouchAnotherUsersRow`
  钉的是全量接口特有的攻击面 —— 不是"猜别人的 id 去查"，而是"把别人的 id 混进提交的顺序里"。
  后者**只断异常不够**：一个"先按提交的 id 逐条写、写完才发现集合对不上"的实现同样会抛，
  所以必须回查库里对方的 `sort_order` 有没有动
- `AnniversaryIsolationTest` —— 同 `PlanTaskIsolationTest`，另加一条本模块特有的用例。
  `upcoming` 是"把当前用户的全部记录取出来、再在 Java 里筛"，SQL 里**没有任何 WHERE**，
  隔离全靠拦截器，所以这条路径值得单独钉。验证方式：把表加进 `TABLES_WITHOUT_USER_ID`
  跑一遍，看别人的生日是不是当场出现在你的提醒里（会）
- `MemoIsolationTest` —— 同 `PlanTaskIsolationTest`，验 `wb_memo` 的隔离。
  它多钉了一条**搜索**路径：这是全仓库唯一一条 WHERE 由代码拼出来的查询
  （其余都是等值匹配或主键查），拼错了是能绕过隔离的
- `ExpenseIsolationTest` —— 同 `PlanTaskIsolationTest`，验 `wb_expense` 的隔离，
  另加两条本模块特有的：**两个汇总接口只统计自己的记录**（它们各自是一条
  `GROUP BY`，条件里没有 `user_id`，隔离全靠拦截器），以及**已逻辑删除的记录不计入汇总**
  —— 汇总走的是 `selectMaps`，不经过实体，逻辑删除是否被拼进去要单独确认
- `PlanTaskServiceTest` —— 每日计划的服务层用例，主线是**排序**（`PlanTaskIsolationTest`
  验的是"别人的碰不到"，它验的是"自己的排得对不对"）。三条：重排按下标写回 `0..n-1`
  且**要回查库**（只看返回值的话，"只在内存里排了排、压根没写回"的实现照样全绿）；
  `taskIds` 与当天集合对不上（少 / 多 / 重复）一律 400 且**一条都不改**；
  以及 `createAppendsToEndAfterReorder` —— 它钉的正是本次修掉的缺陷，
  重排之后再新增必须落在末尾而不是第 2 位
- `MemoServiceTest` —— 第一个**服务层**用例，验的是写接口的**响应形状**而不是隔离：
  POST / PUT 返回的 `createTime` / `updateTime` 必须非空且格式正确。
  这个 bug 上过线：数据库的 `DEFAULT CURRENT_TIMESTAMP` 填了值，
  但 MyBatis-Plus 不把它带回来，于是 POST 返回 `null`、紧接着 GET 却有值。
  **上一条隔离测试当时是全绿的** —— 它压根不看那两个字段。
  两个类盯的是不同的东西，缺一个就会漏掉这一类
- `ExpenseServiceTest` —— 消费的服务层用例，三条主线：**金额的精度与写法**
  （`0.10 + 0.20` 恰好是 `0.30`，把"金额不许用 FLOAT/DOUBLE"变成会红的断言；
  `10.5` 进、`10.50` 出）、**写路径的响应形状**、**入参校验**
  （分类合法性、区间颠倒、`year` 越界、以及"筛选用的非法分类不算错"这条刻意差异）。
  还有一条 `updateAdvancesUpdateTime` 钉 `ON UPDATE CURRENT_TIMESTAMP` 真的生效 ——
  它 `sleep(1100)`，因为 DATETIME 只到秒，不跨秒就分不清"变了"和"没变"
- `EntityTimestampConventionTest` —— **纯结构断言，不连库**。扫 `@TableName` 找出全部实体，
  凡是声明了 `createTime` / `updateTime` 的都必须带
  `@TableField(updateStrategy = FieldStrategy.NEVER)`。它盯的不是某一次行为，
  而是"新加实体时别忘了这个注解"—— 那件事没有任何运行时症状。
  **已验证过它逮得住**（摘掉 `Memo.updateTime` 上的注解，当场变红并点名报出来）。
  另有一条常驻用例 `scannerFindsEntities`：万一扫描器哪天扫不到东西，
  主用例会因为"没有违规项"而永远绿灯 —— 一条永远绿灯的守卫比没有守卫更糟
- `DashboardServiceTest` —— 首页聚合的**隔离 + 自洽**。它是全仓库唯一一次同时返回六张表，
  两类风险都聚在这里：六份数据是不是都只含自己的（`memoCount` 那条最要紧，
  它底下的 `selectCount(null)` 代码里没有 WHERE）；以及 `total` / `completed` /
  `tasks` 三个数对不对得上、是不是只统计今天。
  **已验证过它逮得住**：把 `wb_memo` 加进 `TABLES_WITHOUT_USER_ID`，
  本类当场红掉 4 条（`expected: 2L but was: 85L`）。
  第六个字段 `latestNews` 是这里**唯一一个不按用户分**的，所以它验的是反面：
  两个用户的 `latestNews` 必须一致，且与 `newsService.latestToday(5)` 逐条相等 ——
  往 `wb_news` 里种数据的清理也只能按**标题前缀**删，那个按用户循环清理的写法够不着它
- `TodayPlanVOTest` —— 纯单元（不连库）。钉的是"`total` / `completed` 必须由
  `tasks` 推导"这个结构，另有一条不变量式的用例扫一大片组合。
  它和 `DashboardServiceTest` 分工不同：那边验接了真实数据库之后三个数还对不对得上
- `YearlyRecurrenceTest` —— 跨年推算的纯单元测试（不连库，<1ms）。这条最值得写：
  生日算错的表现很隐蔽 —— 界面不报错，只是安静地不提醒，所以闰年、当天、跨年这些
  边界逐个钉死，另加两条不变量式的用例扫一大片
- `JacksonConfigTest` —— 无数据库，验证日期格式与 null 字段不被吞掉
- `CourseTimeTest` —— 周次与单双周的**纯单元测试**（不连库）。它和 `YearlyRecurrenceTest`
  是同一类：算错了界面上不会有任何提示，只是那门课安静地不出现在该在的格子里。
  单双周按**学期第几周**判而不是按日期（`dayOfWeek` 与奇偶无关），
  另有一条 `parityTable` 把第 1–6 周三种周类型的结果逐周写死，
  改判法时它会把"哪一周变了"直接列出来
- `SemesterIsolationTest` —— `wb_semester` 的隔离，外带两条**跨表**规则：
  **有课程时不许删学期**（并断言提示里的门数，只说"还有课程"用户不知道该删几门）、
  **改小 `totalWeeks` 时超范围的课会拦住这次修改**（断言里带课程名与它排到的周数）。
  各配一条"合法时必须放行"的用例 —— 否则"永远拒绝"也能全绿。
  另有 `deleteIsNotBlockedByAnotherUsersCourses`：别人学期里的课**不能**算在自己头上，
  否则 A 删自己那个空学期会被 B 的课挡住，提示还说"还有 3 门课"，用户无从下手
- `CourseIsolationTest` —— `wb_course` 的隔离，本模块特有的用例最多，因为
  **`semester_id` 是一条租户插件管不到的越权通道**：拿着别人的学期 id 建课 / 把自己的课挪进去，
  两条都钉了（前者断言"库里一行都不多"）。`listBySemester` / `listOnDate` 两条查询路径也各有一条，
  后者正是首页 `todayCourses` 底下那个 `selectList(null)`
- `CourseServiceTest` —— 课程的服务层用例，主线是**入参校验**（星期几 1–7、节次 1–6、
  开始节次不晚于结束、周次落在学期范围内、周类型只能是 0/1/2）与**写路径的响应形状**
  （`createReturnMatchesSubsequentRead`：新增返回的对象必须与随后查到的完全一致）。
  `updateClearsTeacherAndLocation` 钉的是"清空要真的写进库" ——
  MyBatis-Plus 默认跳过 null 字段，所以 `CourseServiceImpl#apply` 把可空的
  老师 / 地点 `trimToEmpty` 成**空串**（PUT 是全量替换，留成 null 的话那条 SET 会整条消失，
  界面上看着已清空、刷新一下旧值又回来了）
- `NewsServiceTest` —— 新闻的服务层用例，两类主线都是本模块独有的。
  **读取**：只取今天、按 `publishTime` 倒序、没有时间的排最后（`listByDateFiltersAndOrders`
  种数据时刻意打乱插入顺序，否则"插入顺序恰好等于查询顺序"会被误判成排序生效）。
  **抓取**：幂等（连跑两次第二次写 0 条）、同一次抓取内部也去重、来源返回空数据时
  一条都不写、来源失败时**异常照抛出去**（让 `NewsFetchJob` 去决定跳过）、超长标题被截断。
  另有两条别的模块给不出的：`newsIsSharedAcrossUsers`（两个用户同一份）与
  `refreshWorksWithoutLoginContext`（调度线程上无登录态也能跑）。
  假来源是直接 `new NewsServiceImpl(newsMapper, client)` 塞进去的，
  不走 Spring 容器 —— 因此不必为测试改生产代码的注入方式。
  清理**按标题前缀 `[用例]新闻-`**删，不能按日期：库里真的有定时任务在写今天的数据
- `JuheNewsSourceClientTest` —— 纯单元，不连库也不连网（把第三方响应写成字符串喂进去）。
  钉的是解析与"什么算失败"：`error_code` 非 0 抛业务异常（提示里带 reason 与 code）、
  缺 `error_code` 也算失败、非 JSON 响应要把报文前缀带进异常、`result.data` 为 null 返回空列表、
  时间缺失 / 只有日期 / 解析不了三种都**保留该条**（宁可没有时间，也不要少一条新闻）、
  无标题的条目丢弃。整个类不碰数据库，因为这一层本来就不该知道库的存在

前端：

- Element Plus / Pinia / vue-router / Axios 均已安装
- `src/utils/request.ts` 统一封装（注入 token、处理 401 跳登录）
- `vite.config.ts` 已配 `server.proxy`，把 `/api` 转发到后端 8080
- **日期一律走 `src/utils/date.ts`，不要用 `new Date()` 那一套**。两处坑：
  `toISOString()` 取的是 UTC，在东八区上午 8 点前会得到前一天（白天看不出来，早上才炸）；
  `new Date('2026-09-19')` 按 UTC 午夜解析，同样会偏。另外 `el-date-picker` 的
  `value-format` 用的是 dayjs 记号（`YYYY-MM-DD`），和后端 Java 的 `yyyy-MM-dd` 长得像但不是一回事
- **`@Valid` 只管请求体，不管 URL 查询参数的类型转换**。`LocalDate` 查询参数必须
  自己带 `@DateTimeFormat(iso = ISO.DATE)`，`JacksonConfig` 覆盖不到 MVC 这一层
- 触屏/悬停之外的交互：`PlanView.vue` 里行内编辑用双击或铅笔图标进入，Enter 保存、
  Esc 取消。取消靠 `editingId` 置空挡掉随后那次 blur，否则"取消"会把改动存进去
- **每日计划的拖动排序用 sortablejs**（全仓库唯一的拖拽库，只为这一处引入）。
  它有几个反直觉的坑，都是"不报错、只是不工作"那一类：
  - **实例必须 `watch(listRef, ...)` 建，不能 `onMounted`** —— `<ul>` 挂在
    `v-if="tasks.length"` 上，空列表时那个元素根本不存在。挂载时初始化一次的话，
    用户从空列表开始加第一条，Sortable 是失效的，拖不动也不报错
  - **`filter` 必须排除 `.el-checkbox` / `.task-actions` / `.task-edit`**，否则点"删除"
    会先起拖。它按"从事件目标往上找最近的祖先"匹配，所以 `.el-checkbox__inner`
    也被第一条接住，不必再单列
  - **`preventOnFilter` 要显式写 `false`**（默认是 `true`）：默认值会把过滤元素的
    默认行为一并 `preventDefault`，后果是勾选框点不动
  - **长按是 `delay: 400` + `delayOnTouchOnly: false`**，桌面端鼠标也走长按 ——
    两端手势一致，且"按住 400ms"天然与"双击进编辑"错开
  - **`touchStartThreshold: 4`** 让手指挪几像素就判为纵向滚动，不跟滚动抢手势
  - **`onEnd` 里必须先按新顺序重排 `tasks` 数组**：Sortable 改的是**真实 DOM**，
    Vue 的 vdom 还记着旧顺序，两边不一致时一旦有别的更新触发重渲染，列表会弹回去。
    顺序**从 `evt.oldIndex` / `newIndex` 推**，不要去读 `listRef.children` ——
    触摸端 Sortable 会往 `<ul>` 里塞一个跟手的克隆节点，读 children 得先分辨它是谁
  - 进编辑态时用 `sortable.option('disabled', true)` 就地关掉，不必销毁重建
- **首页「今日计划」不要为顺序做任何事**：它复用 `GET /api/dashboard` 的
  `todayPlan.tasks`，与 `GET /api/plan-task` 同源同序，后端顺序一变它自动跟着变。
  在首页再排一遍就又有了两个口径
- **`el-select` 放进 flex 行里会被压成一个箭头宽**，选中值随即被裁掉，看上去像没选上。
  得给那个 `el-form-item` 加 `flex: 1`（见 `AnniversaryView.vue` 的 `.date-row`）。
  直接放在 `el-form-item` 下的 select 不受影响，所以这个问题只在并排的日期选择器上冒出来
- 首页的提前提醒与纪念日页共用 `components/UpcomingAnniversaryList.vue`：
  "还有几天"的说法只该有一处实现，两边各写一遍迟早显示成两个不同的天数
- 首页的三块数据来自**一次** `GET /api/dashboard`（见 `api/dashboardApi.ts`），
  不要为了某一块单独再调一次 `/api/anniversary/upcoming` 之类的接口 ——
  那样又会退回到三个 loading 各亮各的，聚合就白做了
- 首页今日任务是**只读**的：不做勾选框、不进编辑，要改去每日计划页。
  两处都能改的话，同一件事就有了两个入口，出问题时不知道是哪边写的
- 今日任务一条都没有时显示"今天还没有安排"，而不是"已完成 0 / 0" ——
  后者看着像出了错。同理，生日没有临近记录时卡片上不给数字，空着比"0 条临近"自然。
  **今日消费的 `0` 要照实显示成 `¥0.00`**，正好相反：它是今天确实还没花钱，
  是个有意义的数字，空着反而像没取到数据
- **金额一律走 `src/utils/money.ts` 的 `money()`**，别各处 `toFixed(2)` 拼字符串 ——
  它带千分位，且首页和消费页都要用。这个模块**故意没有 `add()` / `sum()`**：
  汇总在后端做（见后端一节），前端把列表里的金额加起来就会多出一份可能分叉的口径
- **字号只有一处来源：`styles/tokens.css` 的六个 `--wb-text-*`**，页面里一律
  `var(--wb-text-*)`，不要写死 px。iOS 改版后的字阶是
  **xs 13 / sm 15 / base 17 / lg 20 / xl 22 / 2xl 28**，对应 iOS 的
  footnote / subhead / body / title3 / title2 / title1。调大小仍是**整阶一起动**，
  不是只抬 base —— 全站引用里 sm 和 xs 合起来占七成以上，只抬 base 的后果是
  "正文大了、紧挨着的说明没大"。**lg 必须跟着 base 走**：base 到 17 后 lg 若留在
  17，卡片标题就与正文同号
- **`--wb-text` / `--wb-text-secondary` / `--wb-text-muted` / `--wb-text-faint`
  是四个角色，不是四个深浅可随意互换的灰**：正文、次级（≈5.9:1）、弱化说明、
  占位与禁用。最淡那档（#8E8E93）**只给 placeholder / disabled**，拿它写正文
  在浅色下过不了 AA
- **`--wb-primary` 有三个角色，不要混用**：`--wb-primary` 是强调色（图标、焦点环、
  图表、勾选填充）；`--wb-primary-text` 是链接 / 选中文字（更深，过 AA）；
  `--wb-primary-fill` 是实心按钮与当前页底色（白字过 AA）。#007AFF 白字只有
  4.02:1，把它铺到按钮底或分页当前页上，字就偏淡了
- **Element Plus 的字号只有一部分读 `--el-font-size-base`**，这是本项目最容易
  漏的一处。另有一批把字号写在**组件自己的类**上或者干脆是编译时写死的字面 px，
  一个都不读变量，必须逐个写元素级覆盖（都在 `styles/index.css` 的「字号」那一小节）。
  三个已实测的坑，都是"改了看不见效果"的典型：
  - **`.el-select__wrapper` 写死 `font-size:14px`** —— 它就是下拉框里**显示的那个值**。
    漏掉这一条，改完字号后页面上会留下十几个仍是 14px 的下拉框，而旁边的标签和
    输入框都长大了。注意 `--el-select-input-font-size` 管的是**下拉箭头图标**，不是它
  - **`.el-input--large` 写死 14px** —— 登录 / 注册页那两个大输入框，
    不补会出现"输入框 14px、旁边按钮 17px"
  - **`.el-dialog__body` 走 `--el-dialog-content-font-size:14px`**（声明在 `.el-dialog` 上）

  **同一个类名在 EP 的 CSS 里往往挂着好几条按上下文生效的规则**
  （`.el-checkbox__label` 就有 14 / base / 16 / 12 四条，谁赢取决于它在哪个组件里），
  所以**别读 EP 的 CSS 猜哪个生效**。这条按文件猜错过两次、两个方向各一次
  （先是把 `--el-select-input-font-size` 当成显示值，改口后又当成它跟着 base 走，
  两次都不对）。做法是改完在浏览器里量那个元素的实际渲染字号 ——
  仓库外有 `wb-browser-tools/font-probe.mjs`，它把每个页面的字号聚成直方图，
  谁没跟着变一眼可见
- **想覆盖 EP 的高权重规则，权重必须按它的选择器逐字对齐**。分段控件的选中态
  是 `.el-radio-button__original-radio:not(:disabled)+.el-radio-button__inner`
  （0,4,0）：只写 `:checked + ...` 是 0,3,0，会被压回去，表现是**改完仍显示
  蓝底白字**。同理，它的三个 `--el-radio-button-checked-*` 变量定义在
  `.el-radio-button` 自己身上，写在父级 `.el-radio-group` 上不生效 ——
  子元素的自身声明会盖掉继承值。这两条都是实测出来的（用 `contrast.mjs`
  量渲染结果），不是读源码推的
- **控件高度必须逐个元素写，`--el-component-size` 一个人管不住**：它的消费方只有
  `.el-input` / `.el-date-editor` / `.el-input-tag` 三个，而 `.el-button` /
  `.el-select__wrapper` / `.el-checkbox` / `.el-pagination` 各自把高度写死。
  现在的做法是把 `--el-component-size` 与 `--wb-control-h` 都定成 36px，
  再在 `index.css` 里给 `.el-button` / `.el-input__wrapper` / `.el-select__wrapper`
  显式写 `min-height / height`，三者才对得上；大号是 44px（登录 / 注册）。
  只改变量的话，同一行会出现三种高度，看着像 bug
- **外观是三态：`system` / `light` / `dark`，默认跟随系统**（`src/utils/theme.ts`，
  侧栏底部的太阳/月亮按钮）。存 `localStorage['wb-theme']`；**`index.html` head 里的
  内联脚本和 theme.ts 必须用同一个键**。那个脚本要在**首帧前**按"已存偏好优先、否则
  系统值"挂 `.dark`，否则会先闪一下白；它每次变化都重读存储，所以手动选了浅色之后，
  系统再切深色也不会把它翻回去。
  `main.ts` 的引入顺序是硬约束：EP 基础 CSS → `element-plus/theme-chalk/dark/css-vars.css`
  → `@/styles/index.css`。EP 的深色变量挂在 `html.dark`（0,1,1）上，只写 `:root`
  （0,1,0）会被整份压回去 —— 所以 `index.css` 里那层 EP 变量重映射的选择器是
  **`:root, html.dark`**，表格变量也声明在那里而不是 `.el-table` 上，同一个理由
- **手动切主题不会触发 `matchMedia` 的 change**，所以 `setThemeMode` 会额外派发
  `wb-theme-change`；`EChart.vue` 同时监听这两个来源并重新 `setOption`
  （只读 CSS 变量、不销毁实例）。新加任何"在初始化时读主题"的组件，
  都要照这个模式接一份，否则症状是"界面切了、它没切"
- **玻璃只给外壳**：侧栏、桌面端的 `.wb-page-header`、dialog、message-box、
  popper / dropdown、message 用 `--wb-glass*` + `backdrop-filter`。
  `.wb-card` 是半透明常规材质，**故意不加 `backdrop-filter`** —— 卡片数量多、
  面积大，滚动时每个都在重新采样，是集显机器上最先掉帧的地方。
  课程格子、表格、sticky 时段列用 `--wb-surface-solid`（不透明）：半透明会让
  横向滚过去的课块从粘性列底下透出来
- 圆角分四档：`--wb-radius-sm` 10（控件）、`--wb-radius` 14（列表/分组）、
  `--wb-radius-lg` 22（卡片）、`--wb-radius-xl` 28（登录卡与大弹窗）、
  `--wb-radius-pill` 999（按钮/标签/分段控件）。不要再写死 px
- 品牌标只有一份实现：`styles/index.css` 的 `.wb-brand-mark` / `.wb-brand-name`，
  侧栏与登录页共用；`AuthLayout` 与 `LoginView/RegisterView` 的 `.auth-form`
  排布也提到了全局 —— 两页原本各抄一份、字节完全相同
- 图表统一走 `components/EChart.vue`，不要在页面里各写一份 `echarts.init`：
  实例用 `shallowRef`（`ref` 会给 echarts 内部几百个对象套 Proxy）；
  用 `ResizeObserver` 而不是 `window.resize`（侧栏折叠、路由切换也会改变容器宽度）；
  每次 `setOption(option, true)` 走 notMerge（默认合并会让消失的图例留在屏幕上）；
  销毁顺序是 `observer.disconnect()` 先于 `chart.dispose()`
- **ECharts 既不读 CSS 变量，也不会从 body 继承字号或颜色** —— 它的
  `textStyle.fontSize` 默认写死 12px，默认调色板是自带的那套蓝绿黄。
  `EChart.vue` 因此在 `setOption` 前统一从 CSS 变量读一遍主题：字号取
  `--wb-text-xs`、调色板取 `--wb-chart-1..6`、轴线 / 分割线 / 图例 / tooltip
  一并补上，页面不必各写一份。系统深浅色切换时它监听 `matchMedia` 后重设
  （只 `setOption`，不销毁实例），所以图也会跟着变，不会停在浅色那套
- 两张图的数据绘制细节：饼图扇区留透明缝（`borderColor: 'transparent'` +
  `borderRadius`）读成 iOS 的分离色块；折线 `showSymbol: false`、线宽 2.5
- **图表容器要给固定 `height`，`min-height` 不行** —— echarts 初始化时量到 0 高度，
  之后不会自己长回来，画出来的是一张高度为 0 的空白。见 `ExpenseView.vue` 的 `.chart-box`
- echarts 按需引入（`echarts/core` + 各 `echarts/charts`、`components`、`renderers`），
  消费页因此是**独立懒加载 chunk**（500 kB 量级）。别改成整包引入 ——
  那笔体积会摊到首屏，而首页只显示一个"今日 ¥xx.xx"的数字，用不上任何图表
- 消费页保存后，**若这一笔落在当前筛选范围之外就重置筛选**并说明原因
  （"已保存；这一笔不在当前筛选范围内，已重置筛选"）。不重置的话，
  补录一笔上个月的账，界面看上去像没保存上 —— 而它其实已经写进库了
- 课程表用 **CSS Grid**，靠显式 `grid-column` / `grid-row` 定位每一块课。
  **第 1 列是时段带，7 个星期是第 2..8 列**；表头在第 1 行、节次行从第 2 行起。
  写选择器或验证脚本时差 1 的表现是"每一列都匹配不上"，而不是"整体偏一列"，
  很容易误判成布局没生效
- 课程表保存后，**若这一周不在课程的周次范围内就跳到那门课的第一周**并说明原因
  （"已保存；这门课从第 3 周开始，已跳到那一周"）。和消费页那条是同一个道理：
  不跳的话，把一门课改成 3–4 周时正看着第 1 周，界面上什么都不会变，像没保存上
- 周次与单双周的判断（`occursOnWeek`）在 `types/course.ts` 里是后端 `CourseTime` 的**镜像**。
  翻周纯在前端做，后端只有一个 `listOnDate` 管"今天"，所以这份镜像省不掉 ——
  但改判法时必须两边一起改
- `sectionText` / `weekRangeText` 这类文案函数只有一处实现（`types/course.ts`），
  课表格子、列表、首页今日课程都调它。各写一遍的话，同一门课在两处会显示成
  "第 1-2 节" 和 "1-2 节"，没人会当成 bug 报上来
- **列表页的写操作（`save` / `remove` / `init`）必须自己 `catch`**，哪怕只是 `catch {}`。
  后端拒绝（400/404）时 axios 抛的是 rejection，不接住就冒成一条 `unhandled rejection`，
  在浏览器里表现为一条来源不明的 [`pageerror`] —— 真正有用的那句提示已经在
  `ElMessage` 里给过用户了，这条噪音只会把排查方向带偏
- **`el-dialog__footer` 是 `text-align: right` 的行内布局**，往按钮上加
  `margin-right: auto` **不管用**（auto 外边距只对块级/弹性项生效）。
  要把"删除"单独推到最左边，得先用 `:deep(.el-dialog__footer) { display: flex }` 把它变成 flex。
  它是 el-dialog 渲染的、不在本组件模板里，scoped 选择器够不到，必须 `:deep()`
- `/news` 页是**只读**的：没有新建 / 编辑 / 删除，也**没有"立即刷新"按钮**。
  缺刷新按钮不是漏做 —— 抓取走后台定时任务，而这个接口背后的免费额度有限，
  一个谁都能点的刷新按钮就是一个人人可点的放大器。页面顶多显示"今日已更新"，
  想换一批等下一轮抓取
- 新闻为空时 `/news` 页的空状态**必须说明为什么**（要配 `JUHE_NEWS_KEY`）。
  只说"今天还没有新闻"的话，用户无从判断是没配、抓取坏了、还是真的没新闻 ——
  三种情况的处理方式完全不同
- `timeText()`（`types/news.ts`）只有一处实现，首页卡片与 `/news` 页都调它。
  和 `UpcomingAnniversaryList` 是同一条规矩：`"2026-09-21 08:30:00"` → `"09-21 08:30"`
  这种切分各写一遍，迟早一处显示成 9-21、另一处 09-21。
  它**纯字符串切分、不经过 `Date`** —— 时间戳已经由后端格式化好了，再解析一次
  只会多出一个可能与后端分叉的时区口径（见上面日期那一节）
- **首页新闻卡片不显示条数**，只写"今日已更新"。聚合接口只带前 5 条，
  卡片上写"共 5 条"会与 `/news` 页的真实条数对不上，而这个数字没有任何人会去核。
  同一份数据在两处给出两个数，比不给数糟得多
- 新闻一条都没有时，**首页那一整块不出现**（`v-if`），不留一张"暂无新闻"的空卡片；
  但模块卡片照旧、且**不给数字**（不是"今日 0 条"）。这条与"今日消费的 `0` 要照实
  显示成 `¥0.00`"看着像互相矛盾，其实判的是不同的问题：消费的 0 是"今天确实还没花钱"，
  是个有意义的数字；新闻的 0 是"这台机器今天什么都没抓到"，属于后台状态，
  摆到首页上只会让人以为功能坏了
- 没有 `url` 的那条渲染成 `<span class="news-title is-plain">`（浅一档、无下划线），
  **不是空 `href` 的 `<a>`** —— 后者点下去会跳到当前页，看着像点了没反应。
  有 `url` 的才是链接，且一律 `target="_blank" rel="noopener noreferrer"`

窄屏（≤768px）适配：

- **断点全站只有 `max-width: 768px` 这一个**（另有一处既有的
  `ExpenseView` 图表单列 `max-width: 900px`）。769–1024px 的内容区还有 500px 以上，
  各页自己的横向滚动够用。断点一多，每加一个页面都要重新想"它落在哪一档"
- 窄屏侧边栏**缩成 56px 图标栏，不是抽屉**，所以没有开关状态、遮罩、Esc、锁滚动这一套。
  桌面端宽度的唯一来源仍是 `--wb-sidebar-width`（268px），窄屏是在
  `WorkbenchLayout` 的媒体查询里覆写 `.sidebar`，**没有动那个 token**
- 图标栏里文字被 `display: none` 隐藏 —— 这**同时把它从无障碍树里摘掉**，
  所以导航项和退出按钮都必须补 `aria-label`，否则读屏软件读到的是 7 个没有名字的链接
- 退出按钮的图标 `.logout-icon` 默认是 `display: none`，只在窄屏显形。
  这是为了守住"桌面端零变化"：不加这一条，桌面端会多出一个原本没有的图标
- **`@media (hover: none)` 判的是输入方式，不是屏幕宽度** ——
  1440px 宽的触摸屏笔记本同样没有悬停，而手机外接鼠标是有的。
  四处"平时 `opacity: 0`、悬停才显形"的操作按钮（`PlanView` 的 `.task-actions`、
  `AnniversaryView` 的 `.item-actions`、`MemoView` 的 `.memo-actions`、
  `ExpenseView` 的 `.row-actions`）都在这个查询里一律显形。
  其中消费那一处最急：表格行不是可聚焦元素，`:focus-within` 那半条也指望不上，
  **触屏下这个"删除"按钮原本既看不见、又找不到任何办法让它显形**
- 页面外壳 `.wb-page` / `.wb-title` / `.wb-subtitle` / `.wb-page-header`
  已提到 `styles/index.css`（原先在 7 个视图里各抄一份，光改 padding 就要改 7 个文件）。
  **类名带 `wb-` 前缀不是洁癖**：Vue 的 `scoped` 会把视图里的 `.page` 编译成
  `.page[data-v-xxx]`（权重 0,2,0），全局的 `.page`（0,1,0）**压不过它**，
  只能上 `!important`。**首页的 `.page-header` 是唯一没并进去的一个** ——
  它是块级、没有左右分栏，套上 `space-between` 的 flex 行会让标题块收缩到内容宽，
  桌面端看得见
- **弹窗宽度用一条全局 `.el-dialog { max-width: calc(100vw - 32px) }` 兜底**，
  不去逐个改那 5 处写死的 `width` 属性（440 / 420 / 480 / 560px，落在 4 个页面）。
  两层理由：改 5 处是 5 次机会漏一个；
  而 el-dialog **会 teleport 到 body**，scoped 样式本来就不该管它
- **换行看的是 flex base size，不是收缩后的宽度** —— 这是窄屏适配里最容易白干的一处。
  `white-space: nowrap` 的元素，base size 就是那串很长的不换行文本，
  一个人就超过整行，于是它后面的兄弟必然被挤到下一行，**怎么调 `order` 都没用**。
  实测踩过两次：`UpcomingAnniversaryList` 的姓名把"就是今天"挤到了第三行，
  `AnniversaryView` 的姓名把"21 日"独自留在第一行、整条记录摊成五行。
  修法都是把它的 `flex-basis` 归零（`flex: 1 1 0`），让它不参与"放不放得下"的判断
- 反过来，**只想让某项换行、其余留在第一行时**，不要去设 `flex-basis: 100%`
  ——那会让**同类的每一项各占一行**。首页今日课程那一行有两个 `.course-meta`
  （地点、老师），设了就会变成"节次 / 课名 / 地点 / 老师"四行
- 首页今日课程那一行另有一步：仅"允许换行"不够，地点和老师加起来往往不到 130px，
  它们会心安理得留在第一行，被挤扁的还是课名（实测只剩 91px）。
  给课名一个 `min-width: 50%` 逼 meta 让位（改后 137px）
- 课程表窄屏靠 `.grid-scroll` 既有的 `overflow-x` 横滑，**时段列用
  `position: sticky; left: 0` 钉住**，否则翻到周三就不知道是哪一节。
  sticky 是相对最近的滚动祖先定位的，`left: 0` 就是内容区左边缘，
  **不必去算侧边栏那 56px**；底色必须有（`.corner, .band, .day-head, .slot, .block`
  那条统一给的），不然滚过去的课块会从这一列底下透出来
- 消费的明细表**不压列宽**，交给 el-table 自身的横向滚动（5 列最小 610px）
- 窄屏验证脚本在仓库外 `C:\Users\43146\wb-browser-tools\mobile-check.mjs`
  （`node mobile-check.mjs` = 390×844 触摸设备，`--desktop` = 1440×900）。
  **两条验收指标都反直觉，别照抄常见写法**：
  - `document.documentElement.scrollWidth <= innerWidth` 在本仓库**恒真** ——
    `WorkbenchLayout` 的 `.content` 只写了 `overflow-y: auto`，按 CSS 规则
    `overflow-x` 会因此**计算成 `auto`**，超宽内容是在内容区**内部**滚，
    页面主体压根不会横向滚动。改为逐元素量：凡 `overflow-x: visible` 且
    `scrollWidth > clientWidth` 的才算溢出（`overflow-x` 不是 visible 的**故意跳过**
    —— 带 ellipsis 的标题正是靠裁剪，算进来会满屏假阳性）
  - `page.screenshot({ fullPage: true })` **只拍到一屏** —— 同一个原因，
    body 不滚、滚的是 `.content`，Playwright 以为整页就一屏高。
    消费的明细表、备忘录的翻页器都在这条线以下，所以每个页面要拍两张（首屏 + 滚到底）
  - 脚本分 A–F 六段，其中 **F 段专门证明"窄屏规则真的生效了"**：
    A 段的"无溢出"证明不了这一点 —— 一条 `flex-basis: 100%` 写错位置，
    结果同样是不溢出，只是该换行的没换行。F 段逐条量"那个元素是不是真的跑到第二行去了"
  - 桌面端要跑 `--desktop` 确认没有回退，但**B 段（触屏按钮）在桌面端会跳过** ——
    那里有 hover，`opacity: 0` 是正确行为，跑下去只会得到一条假红

### 启动前必须设置的环境变量

| 变量 | 说明 |
|---|---|
| `JWT_SECRET` | 至少 32 字符。**没有默认值**，不设置则后端启动即失败（见 `JwtUtil`） |
| `DB_USERNAME` / `DB_PASSWORD` | MySQL 账号密码，用户名默认 `root` |
| `DB_HOST` / `DB_PORT` / `DB_NAME` | 默认 `localhost` / `3306` / `stfworkbench` |

后端启动失败时先看是不是漏了 `JWT_SECRET`。前端开发时无需设置 —— 请求经 Vite 代理转发。

**可选变量**（不设也能正常启动）：

| 变量 | 说明 |
|---|---|
| `JUHE_NEWS_KEY` | 聚合数据（`v.juhe.cn`）的 appkey。**不设则跳过新闻抓取**、`/api/news` 返回空列表 —— 与 `JWT_SECRET` 缺了即启动失败刻意相反，理由见上面新闻那一节 |
| `JUHE_NEWS_CRON` | 抓取周期，Spring cron 六段式（秒 分 时 日 月 周），默认 `0 7 * * * *`（每小时第 7 分钟）。**刻意避开整点** —— 整点是各家定时任务扎堆的时刻 |

> 验证抓取链路时把 `JUHE_NEWS_CRON` 调成 `*/15 * * * * *` 之类，
> 然后去看有没有 `scheduling-1` 线程上的日志。**别对着默认的每小时去等**，
> 也别指望"没报错就是没跑" —— 未配 appkey 时那是一条 DEBUG，默认级别下根本看不见。

> **改完后端要重启，别对着旧进程验证。** 现象是"新写的接口一律 500 / 404，
> 日志里每条都落在兜底分支"，很容易误判成新代码写错了。
> 这个坑踩过一次：`/api/semester` 明明刚写完，却一路报 500，
> 查了半天才发现那个 JVM 是**课程模块之前**启动的，`GET /api/dashboard`
> 连 `todayCourses` 这个 key 都没有。前端跑的浏览器脚本更是分不清
> "后端没重启"和"后端有 bug"——它只会把差异报成界面问题。
> 排查顺序固定为：先重启后端，再看日志，最后才怀疑代码。

## 常用命令

前端（在 `stfworkbench-vue/` 下，用 pnpm）：

```bash
pnpm dev          # 启动开发服务器
pnpm build        # 类型检查 + 构建
pnpm type-check   # 仅类型检查（vue-tsc）
pnpm preview      # 预览构建产物
```

后端（在 `workbench-server/` 下）：

```bash
./mvnw spring-boot:run    # 启动
./mvnw test               # 跑测试
./mvnw clean package      # 打包
```

> Windows 上也可用 `mvnw.cmd`。注意本仓库的 Claude Code 会话中，Bash 工具走的是 **Git Bash**，请用 POSIX 语法与正斜杠路径。

## 环境要求

- Node `^22.18.0 || >=24.12.0`（见 `package.json` 的 `engines`）
- JDK 17

## 目录约定

前端：

- `@` 别名指向 `src/`（已在 `vite.config.ts` 配置），导入统一用 `@/...`
- 使用 `<script setup lang="ts">` + Composition API
- 构建流程包含 `vue-tsc` 类型检查，因此类型错误会导致构建失败

后端：

- 基础包 `org.example.workbenchserver`
- 含 Maven wrapper，统一用 `./mvnw` 而非系统 maven

---

## Git 操作

仓库已在根目录 `E:\project\stfworkbench` 初始化，两个子项目位于**同一个仓库**内，长期分支为 `main`。

### 分支模型：简单分支流

- `main` 始终保持可运行，**不直接在上面开发**
- 每个改动开独立分支，完成后合并回 `main`
- 分支命名沿用「命名约定」：`feature/xxx`、`fix/xxx`、`refactor/xxx`、`hotfix/xxx`、`docs/xxx`
- 分支短命：一个分支只做一件事，合并后立即删除

### 日常流程

```bash
# 1. 从最新的 main 切出新分支
git switch main && git pull
git switch -c feature/user-list

# 2. 开发中提交（add 明确指定文件，勿用 git add .）
git add stfworkbench-vue/src/views/UserList.vue
git commit -m "feat(user): 新增用户列表页"

# 3. 推送分支，然后在 GitHub 网页端开 PR
git push -u origin feature/user-list

# 4. PR 合并后回到 main 并清理分支
git switch main && git pull
git branch -d feature/user-list
```

> PR 默认在 GitHub 网页端创建。如需命令行创建，需先安装 GitHub CLI（`gh`）——当前**尚未安装**；装好后可用 `gh pr create --base main --fill`。

### 提交要点

遵循 Angular 规范 `type(scope): message`（见 [提交规范](#提交规范git-commit-message)）。补充要求：

- **一次提交只做一件事**，不混入无关的格式化改动
- `git add` 明确指定文件，避免 `git add .` / `git add -A` 误纳入无关文件
- 提交信息用中文描述业务含义，如 `feat(user): 新增用户分页查询接口`

### Claude Code 会话中的约定

以下几点请严格遵守：

- **提交 / 推送仅在明确要求时执行**，不要自作主张 `commit`
- 动手改代码前先 `git status` 确认工作区状态，避免覆盖未提交的改动
- **禁止 `git push --force`**，尤其禁止对 `main` 强推
- **禁止 `git reset --hard` / `git checkout -- .`** 丢弃改动，除非明确要求
- 前后端改动若成对，放在同一条分支上

### 不应提交的内容

`.env*`、密钥、`node_modules/`、`dist/`、`target/`、IDE 配置目录 —— 已由根级与子项目的 `.gitignore` 覆盖；个人本地记忆 `CLAUDE.local.md` 亦已忽略。

---

## 开发规范

> 本节所列依赖**均已安装**（2026-09-19）。但本节仍是**规范**：写代码时按此执行。
> 若发现代码与本节冲突，以本节为准并回头修正代码。

### 命名约定

**后端 Java**

1. **包名**：全小写，反向域名，分层划分

```
org.example.workbenchserver
├── controller
├── service
├── service.impl
├── mapper
├── entity
├── dto
├── vo
└── common
    ├── result
    ├── exception
    └── util
```

> 基础包沿用脚手架已有的 `org.example.workbenchserver`（对应 pom 的 `groupId` = `org.example`），不改成 `com.xxx.workbench`。

2. **类名**：大驼峰 UpperCamelCase —— `UserController`、`UserServiceImpl`、`UserDTO`
3. **方法名 / 变量**：小驼峰 lowerCamelCase —— `getUserById()`、`userName`
4. **常量**：全大写，下划线分隔 —— `MAX_PAGE_SIZE`
5. **数据库表名 / 字段**：小写 + 下划线 —— `sys_user`、`user_name`，禁止关键字

> 表前缀可选：业务模块前缀，如 `wb_`（workbench）

**前端 Vue3 + TS**

1. **文件**
   - 页面组件：大驼峰 `UserList.vue`
   - 通用组件：大驼峰 `TableSearch.vue`
   - ts / 工具文件：小驼峰 `request.ts`、`userApi.ts`
2. **变量 / 函数**：小驼峰 —— `userList`、`fetchUserList()`
3. **类型 interface / type**：大驼峰 —— `UserInfo`
4. **CSS class**：短横线命名 —— `user-card`

**Git 分支**

- `feature/xxx` 新功能
- `fix/xxx` bug 修复
- `refactor/xxx` 重构
- `hotfix/xxx` 线上紧急修复
- `docs/xxx` 纯文档改动（需求、设计、说明文档）

### 后端分层规范（SpringBoot + MyBatis/MyBatis-Plus）

> 标准四层架构：Controller → Service → Mapper → Entity

1. **Controller**
   - 只负责接收参数、调用 service、封装返回结果，**不写业务逻辑**
   - 参数校验：`@Valid`，异常统一交给全局异常处理器
   - 禁止直接操作数据库
2. **Service / ServiceImpl**
   - 写核心业务逻辑、事务控制（`@Transactional`）
   - 多个 Mapper 联动、数据组装放在 Service 层
3. **Mapper**
   - 数据库 CRUD 操作，MyBatis / MyBatis-Plus
   - 复杂 SQL 写在 xml 文件
4. **Entity**：数据库实体，和表一一对应
5. **DTO**：入参对象（前端传给后端）
6. **VO**：出参对象（后端返回前端）

> ❗禁止直接把 Entity 返回前端，防止字段泄露

**公共包 `common`**

- `Result<T>`：统一返回包装类
- `GlobalExceptionHandler`：全局异常捕获
- 自定义业务异常 `BusinessException`
- 工具类：日期、加密、文件等

### 接口约定 RESTful

1. **请求方法**
   - `GET` 查询资源（安全、幂等）
   - `POST` 新增
   - `PUT` 全量更新
   - `PATCH` 局部更新
   - `DELETE` 删除
2. **URL**：资源名词，小写，短横线分隔

```
GET    /api/user        查询用户列表
GET    /api/user/{id}   查询单个用户
POST   /api/user        创建用户
PUT    /api/user/{id}   修改用户
DELETE /api/user/{id}   删除用户
```

> 统一前缀 `/api`

3. **统一返回体**

```json
{
  "code": 200,
  "msg": "success",
  "data": {}
}
```

- `code=200`：成功；`code=500`：业务异常；`code=401`：未登录；`code=403`：无权限

4. **分页统一参数**

```
pageNum: 1
pageSize: 10
```

返回包含 `total`、`records`

5. **入参**
   - 查询：url 参数
   - 新增 / 修改：`application/json`

### 前端规范 Vue3 + TS + Vite

1. **技术栈**：Vue3 + `<script setup>` + TypeScript + Pinia + Axios + **Element Plus**
   > 组件库已定为 **Element Plus**（2026-09-19 确认）。Pinia / Axios / vue-router / Element Plus 均已安装。
2. **目录结构**

```
src
├── api          接口请求，按模块拆分 userApi.ts
├── assets       静态资源
├── components   公共组件
├── views        页面
├── router       路由
├── store        Pinia 状态
├── utils        工具函数 request.ts、auth.ts
├── types        ts 类型定义
└── App.vue
```

3. **编码规范**
   - 优先使用 `<script setup lang="ts">`
   - 禁止硬编码接口地址，统一封装 axios 请求拦截器
   - 统一处理 token，放在请求头 `Authorization: Bearer xxx`
   - 页面组件拆细，公共组件抽离到 `components`
   - 表单校验：用组件库自带校验规则，统一错误提示
4. **样式**：使用 `scoped`，避免样式污染；尽量使用组件库样式

### 提交规范（Git Commit Message）

采用 Angular 规范：`type(scope): message`

- `feat`：新增功能
- `fix`：修复 bug
- `refactor`：重构，无功能变化
- `docs`：文档修改
- `style`：格式调整（空格、分号，不影响代码）
- `test`：新增 / 修改测试
- `chore`：构建、依赖、工具改动

示例：

```
feat(user): 新增用户分页查询接口
fix(login): 修复token过期判断
refactor: 重构统一返回结果类
```

> 仓库已初始化（`main` 分支），但目前**尚无任何提交**。完整的分支与提交流程见 [Git 操作](#git-操作)。

### 数据库 MySQL 规范

1. **引擎**：InnoDB，字符集 `utf8mb4`，排序 `utf8mb4_general_ci`
2. **必须字段**：`id` 主键自增；`create_time`；`update_time`；`deleted`（逻辑删除，不要物理删数据）
3. **索引**：主键必建；查询条件建立合适索引，禁止过度索引
4. **字段**：尽量 NOT NULL；字符串长度合理；避免 text 滥用
5. **SQL**：禁止 `select *`；大表禁止不带索引查询

// Copyright (c) 2026 Math2Word contributors
// SPDX-License-Identifier: AGPL-3.0-only
// Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"use strict";

// These are editable LaTeX inputs. They use the same parser and export path as pasted text.
const examples = {
    debt: {
        zh: String.raw`债务与保险的边际效应

设 $S_{ji}^D$ 为困境状态集，$\tau_i^L(s)$ 为边际损失。债务的预期成本为

$$
\tau_{ji}^{D} =
\underbrace{
  \overbrace{\Pr(s\in S_{ji}^{D})}^{\text{困境概率}}
  \times
  \overbrace{
    \mathbb{E}\!\left[
      \frac{\tau_i^L(s)}{h_i(s)\gamma_i(s)}
      \,\middle|\,s\in S_{ji}^{D}
    \right]
  }^{\text{困境中的条件期望损失}}
}_{\geq 0}
$$

若困境中的保险赔付比例为 $d_i^{*}(s)$，预期损失的变化为

$$
\tau_{ji}^{I} =
\underbrace{
  \Pr(s\in S_{ji}^{D})\cdot
  \mathbb{E}\!\left[
    \frac{-d_i^{*}(s)\tau_i^L(s)}{h_i(s)\gamma_i(s)}
    \,\middle|\,s\in S_{ji}^{D}
  \right]
}_{\leq 0}
$$

假定困境概率为正，$h_i(s)\gamma_i(s)>0$，损失与赔付均非负。若 $d_i^{*}(s)\equiv d$，则 $\tau_{ji}^{I}=-d\,\tau_{ji}^{D}$。`,
        en: String.raw`The marginal effects of debt and insurance

Let $S_{ji}^D$ be the set of distress states and $\tau_i^L(s)$ the marginal loss. The expected cost of debt is

$$
\tau_{ji}^{D} =
\underbrace{
  \overbrace{\Pr(s\in S_{ji}^{D})}^{\text{Distress probability}}
  \times
  \overbrace{
    \mathbb{E}\!\left[
      \frac{\tau_i^L(s)}{h_i(s)\gamma_i(s)}
      \,\middle|\,s\in S_{ji}^{D}
    \right]
  }^{\text{Expected loss in distress}}
}_{\geq 0}
$$

If insurance pays a share $d_i^{*}(s)$ in distress, the change in expected loss is

$$
\tau_{ji}^{I} =
\underbrace{
  \Pr(s\in S_{ji}^{D})\cdot
  \mathbb{E}\!\left[
    \frac{-d_i^{*}(s)\tau_i^L(s)}{h_i(s)\gamma_i(s)}
    \,\middle|\,s\in S_{ji}^{D}
  \right]
}_{\leq 0}
$$

Assume positive distress probability, $h_i(s)\gamma_i(s)>0$ and nonnegative losses and payouts. If $d_i^{*}(s)\equiv d$, we get $\tau_{ji}^{I}=-d\,\tau_{ji}^{D}$.`
    },
    preferences: {
        zh: String.raw`位似偏好的一次齐次表示

命题　设 $X=\mathbb{R}_+^L$，偏好关系 $\succeq$ 完备、传递、连续、严格单调且位似。固定 $e=(1,\ldots,1)$。对每个 $x\in X$，存在唯一的 $u(x)\geq 0$ 使得 $x\sim u(x)e$，且 $u$ 是一次齐次的效用函数。

证明　记 $a=\min_i x_i$，$b=\max_i x_i$。由 $ae\leq x\leq be$ 和单调性可知 $be\succeq x\succeq ae$。在区间 $[a,b]$ 上定义两个集合

$$
A_x=\{t\in[a,b]\mid te\succeq x\},\qquad
B_x=\{t\in[a,b]\mid x\succeq te\}.
$$

连续性保证 $A_x$ 与 $B_x$ 都是闭集。由 $b\in A_x$、$a\in B_x$ 及完备性可知，两个非空闭集覆盖整个区间。区间连通，故 $A_x\cap B_x\neq\varnothing$。若交集中有 $t_1<t_2$，则 $t_2e\succ t_1e$，与二者都无差异于 $x$ 矛盾。将唯一的交点记为 $u(x)$。

对任意 $x,y\in X$，有 $x\succeq y\iff u(x)e\succeq u(y)e\iff u(x)\geq u(y)$。再取 $\lambda>0$。由位似性，$x\sim u(x)e$ 蕴含 $\lambda x\sim \lambda u(x)e$。利用唯一性得到 $u(\lambda x)=\lambda u(x)$。当 $\lambda=0$ 时，结论由 $u(0)=0$ 直接成立。`,
        en: String.raw`A homogeneous representation of homothetic preferences

Proposition. Let $X=\mathbb{R}_+^L$. Assume that $\succeq$ is complete, transitive, continuous, strictly monotone and homothetic. Fix $e=(1,\ldots,1)$. For every $x\in X$, there is a unique $u(x)\geq 0$ such that $x\sim u(x)e$. The resulting utility function $u$ is homogeneous of degree one.

Proof. Write $a=\min_i x_i$ and $b=\max_i x_i$. Since $ae\leq x\leq be$, monotonicity gives $be\succeq x\succeq ae$. Define two sets on $[a,b]$.

$$
A_x=\{t\in[a,b]\mid te\succeq x\},\qquad
B_x=\{t\in[a,b]\mid x\succeq te\}.
$$

Continuity makes $A_x$ and $B_x$ closed. Both are nonempty since $b\in A_x$ and $a\in B_x$. Completeness gives $A_x\cup B_x=[a,b]$. The interval is connected, so $A_x\cap B_x\neq\varnothing$. If this intersection contained $t_1<t_2$, strict monotonicity would imply $t_2e\succ t_1e$, although both bundles are indifferent to $x$. Call the unique point $u(x)$.

For any $x,y\in X$, we have $x\succeq y\iff u(x)e\succeq u(y)e\iff u(x)\geq u(y)$. Now fix $\lambda>0$. By homotheticity, $x\sim u(x)e$ implies $\lambda x\sim \lambda u(x)e$. Uniqueness gives $u(\lambda x)=\lambda u(x)$. The case $\lambda=0$ follows from $u(0)=0$.`
    },
    constrained: {
        zh: String.raw`线性约束下的最小二乘估计

设 $X$ 列满秩，$R$ 行满秩，记 $Q=X^\top X$。在线性约束 $R\beta=r$ 下最小化 $\frac{1}{2}\lVert y-X\beta\rVert_2^2$，一阶条件可写成分块矩阵

$$
\begin{bmatrix}
Q & R^\top \\
R & 0
\end{bmatrix}
\begin{bmatrix}
\hat{\beta}_R \\ \hat{\lambda}
\end{bmatrix}
=
\begin{bmatrix}
X^\top y \\ r
\end{bmatrix}.
\tag{3.1}
$$

记无约束估计量为 $\hat{\beta}=Q^{-1}X^\top y$。消去 $\hat{\lambda}$ 得

$$
\hat{\beta}_R=\hat{\beta}
-\underbrace{Q^{-1}R^\top(RQ^{-1}R^\top)^{-1}}_{\text{调整矩阵}}
\underbrace{(R\hat{\beta}-r)}_{\text{约束偏差}}.
\tag{3.2}
$$

取 $R=(0,1,1)$ 且 $r=1$。若 $\hat{\beta}_2+\hat{\beta}_3=1$，修正项为零，因而 $\hat{\beta}_R=\hat{\beta}$。`,
        en: String.raw`Least squares under linear restrictions

Let $X$ have full column rank and $R$ full row rank. Set $Q=X^\top X$. Minimizing $\frac{1}{2}\lVert y-X\beta\rVert_2^2$ subject to $R\beta=r$ gives the block system

$$
\begin{bmatrix}
Q & R^\top \\
R & 0
\end{bmatrix}
\begin{bmatrix}
\hat{\beta}_R \\ \hat{\lambda}
\end{bmatrix}
=
\begin{bmatrix}
X^\top y \\ r
\end{bmatrix}.
\tag{3.1}
$$

Write $\hat{\beta}=Q^{-1}X^\top y$ for the unrestricted estimate. Eliminating $\hat{\lambda}$ gives

$$
\hat{\beta}_R=\hat{\beta}
-\underbrace{Q^{-1}R^\top(RQ^{-1}R^\top)^{-1}}_{\text{Adjustment matrix}}
\underbrace{(R\hat{\beta}-r)}_{\text{Gap}}.
\tag{3.2}
$$

Take $R=(0,1,1)$ and $r=1$. If $\hat{\beta}_2+\hat{\beta}_3=1$, the correction vanishes and $\hat{\beta}_R=\hat{\beta}$.`
    },
    basic: {
        zh: String.raw`一元线性回归

设观测值为 $(x_i, y_i)$，样本量为 $n$。用最小二乘法拟合直线，斜率的估计量为

$$
\hat{\beta}_1 =
\frac{\sum_{i=1}^{n}(x_i-\bar{x})(y_i-\bar{y})}
{\sum_{i=1}^{n}(x_i-\bar{x})^2}
\tag{1}
$$

由此得到截距估计量 $\hat{\beta}_0 = \bar{y} - \hat{\beta}_1 \bar{x}$。

拟合值可写为
$$\hat{y}_i = \hat{\beta}_0 + \hat{\beta}_1 x_i \tag{2}$$`,
        en: String.raw`Simple linear regression

For $n$ observations $(x_i, y_i)$, the least squares slope is

$$
\hat{\beta}_1 =
\frac{\sum_{i=1}^{n}(x_i-\bar{x})(y_i-\bar{y})}
{\sum_{i=1}^{n}(x_i-\bar{x})^2}
\tag{1}
$$

The estimated intercept is $\hat{\beta}_0 = \bar{y} - \hat{\beta}_1 \bar{x}$.

The fitted values are
$$\hat{y}_i = \hat{\beta}_0 + \hat{\beta}_1 x_i \tag{2}$$`
    }
};
if (typeof module !== "undefined") module.exports = examples;

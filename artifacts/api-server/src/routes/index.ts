import { Router, type IRouter } from "express";
import healthRouter from "./health";
import medaiRouter from "./medai";

const router: IRouter = Router();

router.use(healthRouter);
router.use(medaiRouter);

export default router;

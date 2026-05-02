import { Router, type IRouter } from "express";
import analyzeRouter from "./analyze";
import prescriptionsRouter from "./prescriptions";
import patientsRouter from "./patients";
import statsRouter from "./stats";
import caseRecordsRouter from "./case_records";

const router: IRouter = Router();

router.use(analyzeRouter);
router.use(prescriptionsRouter);
router.use(patientsRouter);
router.use(statsRouter);
router.use(caseRecordsRouter);

export default router;
